import Link from "next/link"
import {ArrowLeft, Home} from "lucide-react"
import {Button} from "@/components/ui/button";

export default function NotFound() {
    return (
        <main className="flex-grow flex flex-col items-center justify-center px-4 text-center h-full mt-8 min-h-screen">
            <div className="max-w-2xl mx-auto">
                <div className="mb-8 text-gray-500 text-9xl font-bold">
                    404
                </div>

                <h1 className="text-4xl md:text-5xl font-bold text-white mb-6">
                    Article not found
                </h1>

                <p className="text-gray-400 mb-8 text-lg">
                    The page you&apos;re looking for doesn&apos;t exist or has been moved.
                </p>

                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    <Button asChild
                            className="flex items-center !p-6 justify-center gap-2 text-white px-6 py-3 rounded-md transition-all hover:scale-105 hover:border-white hover:border-1 border-1 border-primary"
                    >
                        <Link href="/">
                            <Home size={18}/>
                            Return to home
                        </Link>
                    </Button>

                    <Button asChild
                            className="flex items-center !p-6 justify-center gap-2 bg-transparent border border-gray-700 hover:border-gray-500 text-gray-300 hover:text-white px-6 py-3 rounded-md transition-all hover:scale-105"
                    >
                        <Link href="/blogs">
                            <ArrowLeft size={18}/>
                            Back to blog
                        </Link>
                    </Button>
                </div>
            </div>

            <div className="mt-16 flex gap-8">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"/>
                <div className="w-2 h-2 rounded-full bg-purple-500 animate-pulse"/>
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"/>
            </div>
        </main>
    )
}
