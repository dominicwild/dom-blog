import http from "node:http";
import type { AddressInfo } from "node:net";

type DynamoAttributeValue = {
  S?: string;
  N?: string;
  L?: DynamoAttributeValue[];
};

export type DynamoItem = Record<string, DynamoAttributeValue>;

export type RecordedSesEmail = {
  source: string | null;
  to: string | null;
  subject: string | null;
  html: string | null;
  text: string | null;
};

type DynamoRequestBody = {
  Item?: DynamoItem;
  Key?: { pk: { S: string }; sk: { S: string } };
  IndexName?: string;
  ExpressionAttributeValues?: Record<string, DynamoAttributeValue>;
  FilterExpression?: string;
  ExclusiveStartKey?: { pk: { S: string }; sk: { S: string } };
};

export type MockAwsState = {
  items: Map<string, DynamoItem>;
  sesCalls: RecordedSesEmail[];
  sesShouldFail: boolean;
  sesFailForRecipient: ((email: string) => boolean) | null;
  scanPageLimit: number | null;
  scanEmptyFirstPage: boolean;
};

export type MockAwsServer = {
  url: string;
  state: MockAwsState;
  reset: () => void;
  close: () => Promise<void>;
};

export async function startMockAwsServer(): Promise<MockAwsServer> {
  const state: MockAwsState = {
    items: new Map(),
    sesCalls: [],
    sesShouldFail: false,
    sesFailForRecipient: null,
    scanPageLimit: null,
    scanEmptyFirstPage: false,
  };

  function handleDynamo(target: string, body: DynamoRequestBody) {
    const op = target.split(".")[1];

    if (op === "PutItem" && body.Item) {
      const item = body.Item;
      state.items.set(`${item.pk.S}|${item.sk.S}`, item);
      return {};
    }

    if (op === "GetItem" && body.Key) {
      const item = state.items.get(`${body.Key.pk.S}|${body.Key.sk.S}`);
      return item ? { Item: item } : {};
    }

    if (op === "DeleteItem" && body.Key) {
      state.items.delete(`${body.Key.pk.S}|${body.Key.sk.S}`);
      return {};
    }

    if (op === "Query") {
      const idx = body.IndexName;
      const vals = body.ExpressionAttributeValues ?? {};
      const all = [...state.items.values()];
      const pkVal = vals[":pk"]?.S ?? Object.values(vals)[0]?.S;
      const matched = all.filter((item) =>
        idx === "gsi1pk-gsi1sk-index"
          ? item.gsi1pk?.S === pkVal
          : item.pk?.S === pkVal
      );
      return { Items: matched, Count: matched.length, ScannedCount: matched.length };
    }

    if (op === "Scan") {
      const all = [...state.items.values()];
      const vals = body.ExpressionAttributeValues ?? {};
      const expr = body.FilterExpression ?? "";
      const filtered = all.filter((item) => {
        if (expr.includes("attribute_exists") && !item.email) {
          return false;
        }
        for (const v of Object.values(vals)) {
          if (v.S === "emails" && item.__edb_e__?.S !== "emails") {
            return false;
          }
        }
        return true;
      });

      if (state.scanEmptyFirstPage && !body.ExclusiveStartKey && filtered.length > 0) {
        return {
          Items: [],
          Count: 0,
          ScannedCount: 1,
          LastEvaluatedKey: { pk: { S: "__empty_page__" }, sk: { S: "__empty_page__" } },
        };
      }

      const startIdx =
        body.ExclusiveStartKey && body.ExclusiveStartKey.pk.S !== "__empty_page__"
          ? filtered.findIndex(
              (i) =>
                i.pk.S === body.ExclusiveStartKey?.pk.S &&
                i.sk.S === body.ExclusiveStartKey?.sk.S
            ) + 1
          : 0;

      const slice = filtered.slice(startIdx);
      if (state.scanPageLimit && slice.length > state.scanPageLimit) {
        const page = slice.slice(0, state.scanPageLimit);
        const last = page[page.length - 1];
        return {
          Items: page,
          Count: page.length,
          ScannedCount: page.length,
          LastEvaluatedKey: { pk: last.pk, sk: last.sk },
        };
      }

      return { Items: slice, Count: slice.length, ScannedCount: slice.length };
    }

    throw new Error(`Unsupported DynamoDB op: ${op}`);
  }

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const targetHeader = req.headers["x-amz-target"];
      const target = Array.isArray(targetHeader) ? targetHeader[0] : targetHeader;

      if (target && target.startsWith("DynamoDB_")) {
        try {
          const out = handleDynamo(target, raw ? (JSON.parse(raw) as DynamoRequestBody) : {});
          res.writeHead(200, { "content-type": "application/x-amz-json-1.0" });
          res.end(JSON.stringify(out));
        } catch (err) {
          const message = err instanceof Error ? err.message : "Dynamo error";
          res.writeHead(400, { "content-type": "application/x-amz-json-1.0" });
          res.end(JSON.stringify({ __type: "ValidationException", message }));
        }
        return;
      }

      const params = new URLSearchParams(raw);
      if (params.get("Action") === "SendEmail") {
        const to = params.get("Destination.ToAddresses.member.1");
        state.sesCalls.push({
          source: params.get("Source"),
          to,
          subject: params.get("Message.Subject.Data"),
          html: params.get("Message.Body.Html.Data"),
          text: params.get("Message.Body.Text.Data"),
        });

        const shouldFail =
          state.sesShouldFail ||
          (to !== null && state.sesFailForRecipient !== null && state.sesFailForRecipient(to));

        if (shouldFail) {
          res.writeHead(400, { "content-type": "text/xml" });
          res.end(
            `<ErrorResponse xmlns="http://ses.amazonaws.com/doc/2010-12-01/"><Error><Type>Sender</Type><Code>MessageRejected</Code><Message>Email address is not verified.</Message></Error><RequestId>mock-req-fail</RequestId></ErrorResponse>`
          );
          return;
        }

        res.writeHead(200, { "content-type": "text/xml" });
        res.end(
          `<SendEmailResponse xmlns="http://ses.amazonaws.com/doc/2010-12-01/"><SendEmailResult><MessageId>mock-msg-${state.sesCalls.length}</MessageId></SendEmailResult><ResponseMetadata><RequestId>mock-req-${state.sesCalls.length}</RequestId></ResponseMetadata></SendEmailResponse>`
        );
        return;
      }

      res.writeHead(404);
      res.end("Not found");
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${address.port}`;

  return {
    url,
    state,
    reset() {
      state.items.clear();
      state.sesCalls.length = 0;
      state.sesShouldFail = false;
      state.sesFailForRecipient = null;
      state.scanPageLimit = null;
      state.scanEmptyFirstPage = false;
    },
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

export function setTestAwsEnv(awsUrl: string) {
  process.env.AWS_ENDPOINT_URL_DYNAMODB = awsUrl;
  process.env.AWS_ENDPOINT_URL_SES = awsUrl;
  process.env.AWS_ACCESS_KEY_ID = "test";
  process.env.AWS_SECRET_ACCESS_KEY = "test";
  process.env.AWS_REGION = "eu-west-1";
  process.env.DYNAMO_TABLE_NAME = "test-dom-blog";
  process.env.HASH_KEY = "test-secret-hash-key";
  process.env.SES_FROM_EMAIL_DOMAIN = "blog.dominicwild.com";
  process.env.SEND_EMAILS = "true";
  process.env.CRON_SECRET = "test-cron-secret";
  process.env.VERCEL_PROJECT_PRODUCTION_URL = "blog.dominicwild.com";
}

export function putArticleList(state: MockAwsState, articles: string[]) {
  state.items.set("$blog#id_1|$articlelist_1#id_1", {
    pk: { S: "$blog#id_1" },
    sk: { S: "$articlelist_1#id_1" },
    id: { S: "1" },
    articles: { L: articles.map((slug) => ({ S: slug })) },
    __edb_e__: { S: "articleList" },
    __edb_v__: { S: "1" },
  });
}

export function getStoredArticleList(state: MockAwsState): string[] {
  const item = state.items.get("$blog#id_1|$articlelist_1#id_1");
  return (item?.articles?.L ?? []).map((entry) => entry.S ?? "");
}

export function putConfirmedSubscriber(
  state: MockAwsState,
  { id, emailHash, email }: { id: string; emailHash: string; email: string }
) {
  state.items.set(`$blog#emailhash_${emailHash}|$emails_1#emailhash_${emailHash}`, {
    pk: { S: `$blog#emailhash_${emailHash}` },
    sk: { S: `$emails_1#emailhash_${emailHash}` },
    gsi1pk: { S: `$blog#id_${id}` },
    gsi1sk: { S: `$emails_1#id_${id}` },
    id: { S: id },
    emailHash: { S: emailHash },
    email: { S: email },
    createdAt: { N: String(Date.now()) },
    __edb_e__: { S: "emails" },
    __edb_v__: { S: "1" },
  });
}
