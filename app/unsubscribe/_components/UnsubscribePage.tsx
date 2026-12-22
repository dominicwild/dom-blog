"use client"
import {useSearchParams} from "next/navigation";
import {useEffect, useState} from "react";
import {removeEmailSubscription} from "@/server/dynamo";
import {CheckCircle, Loader2, XCircle} from "lucide-react";
import {Button} from "@/components/ui/button";
import Link from "next/link";

export function UnsubscribePage() {
    const searchParams = useSearchParams();
    const [state, setState] = useState<"loading" | "success" | "error">("loading");
    const [errorMessage, setErrorMessage] = useState<string>("");
    const email = searchParams.get("email");
    const id = searchParams.get("id");

    useEffect(() => {
        const processUnsubscribe = async () => {
            try {

                if (!email || !id) {
                    setState("error")
                    setErrorMessage("The URL is malformed.");
                    return;
                }

                const result = await removeEmailSubscription(id, email);
                if (!result.success) {
                    setState("error");
                    setErrorMessage(result.error);
                    return;
                }
                setState("success");
            } catch (error) {
                setState("error");
                setErrorMessage(error instanceof Error ? error.message : "An unknown error occurred");
            }
        };

        processUnsubscribe();
    }, [searchParams, email, id]);

    return (
        <div className="flex flex-col min-h-screen bg-[#1A2333]">
            <main className="flex-grow flex flex-col items-center justify-center px-4 text-center">
                {state === "loading" && (
                    <div className="max-w-md mx-auto">
                        <div className="mb-8 flex justify-center">
                            <Loader2 size={80} className="text-blue-500 animate-spin"/>
                        </div>
                        <h1 className="text-3xl md:text-4xl font-bold text-white mb-4 animate-pulse">
                            Removing your subscription
                        </h1>
                        <p className="text-gray-400 mb-8">
                            Please wait while we remove your email address...
                        </p>
                        <div className="mt-8 flex space-x-2 justify-center">
                            {[0, 1, 2].map((i) => (
                                <div key={i} className="h-2 w-2 rounded-full bg-blue-500 animate-pulse"/>
                            ))}
                        </div>
                    </div>
                )}

                {state === "success" && (
                    <div className="max-w-md mx-auto">
                        <div className="mb-8 flex justify-center">
                            <div className="relative">
                                <CheckCircle size={80} className="text-green-500"/>
                                <div className="absolute inset-0 rounded-full border-4 border-green-500 opacity-20 animate-ping"/>
                            </div>
                        </div>
                        <h1 className="text-3xl md:text-4xl font-bold text-white mb-4">
                            Unsubscription Confirmed!
                        </h1>
                        <p className="text-gray-400 mb-8">
                            You&apos;ll will now no longer receive notifications when new
                            articles are posted.
                        </p>
                        <div>
                            <Button asChild
                                    className="flex items-center justify-center gap-2 text-white px-6 py-3 rounded-md transition-all hover:scale-105"
                            >
                                <Link href="/">
                                    Return to home
                                </Link>
                            </Button>
                        </div>
                    </div>
                )}

                {state === "error" && (
                    <div className="max-w-md mx-auto">
                        <div className="mb-8 flex justify-center">
                            <div className="relative">
                                <XCircle size={80} className="text-red-500"/>
                                <div className="absolute inset-0 rounded-full border-4 border-red-500 opacity-20 animate-ping"/>
                            </div>
                        </div>
                        <h1 className="text-3xl md:text-4xl font-bold text-white mb-4">
                            Unsubscription Failed
                        </h1>
                        <p className="text-gray-400 mb-8">
                            {errorMessage || "We couldn't remove your subscription."} + {" Please try again or contact dom@dominicwild.com for assistance."}
                        </p>
                        <div className="flex flex-col sm:flex-row gap-4 justify-center">
                            <Button asChild
                                    className="flex items-center justify-center gap-2 text-white px-6 py-3 rounded-md transition-all hover:scale-105"
                            >
                                <Link href="/">
                                    Return to home
                                </Link>
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => window.location.reload()}
                                className="flex items-center justify-center gap-2 bg-transparent border border-gray-700 hover:border-gray-500 text-gray-300 hover:text-white px-6 py-3 rounded-md transition-all hover:scale-105 cursor-pointer"
                            >
                                Try again
                            </Button>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
