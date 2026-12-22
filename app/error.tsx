"use client"

import Link from "next/link"
import {useState} from "react"
import {AlertTriangle, RefreshCw, Home, Mail} from "lucide-react"
import {Spinner} from "@/components/ui/spinner";
import {Button} from "@/components/ui/button";

type ErrorPageProps = {
    statusCode?: number
    title?: string
    message?: string
    showRefresh?: boolean
    showContact?: boolean
}

function StrobeLights() {
    return <div className="mt-16 relative h-20 w-full max-w-md">
        <div className="absolute left-1/4 w-1 h-20 bg-gradient-to-t from-transparent via-red-500 to-transparent opacity-20 animate-pulse"/>
        <div className="absolute left-1/3 w-1 h-20 bg-gradient-to-t from-transparent via-red-500 to-transparent opacity-30 animate-pulse"/>
        <div className="absolute left-1/2 w-1 h-20 bg-gradient-to-t from-transparent via-blue-500 to-transparent opacity-40 animate-pulse"/>
        <div className="absolute left-2/3 w-1 h-20 bg-gradient-to-t from-transparent via-blue-500 to-transparent opacity-30 animate-pulse"/>
        <div className="absolute left-3/4 w-1 h-20 bg-gradient-to-t from-transparent via-blue-500 to-transparent opacity-20 animate-pulse"/>
    </div>;
}

export default function ErrorPage({
                                      statusCode = 500,
                                      title = "Something went wrong",
                                      message = "We encountered an unexpected error while processing your request.",
                                      showRefresh = true,
                                      showContact = true,
                                  }: ErrorPageProps) {
    const [isRetrying, setIsRetrying] = useState(false)

    const handleRetry = () => {
        setIsRetrying(true)
        setTimeout(() => {
            window.location.reload()
        }, 1500)
    }

    return (
        <div className="flex flex-col min-h-screen bg-[#0a0d14]">
            <main className="flex-grow flex flex-col items-center justify-center px-4 text-center">
                <div className="max-w-2xl mx-auto">
                    <div className="mb-10 flex justify-center">
                        <div className="relative">
                            <AlertTriangle size={80} className="text-red-500"/>
                            <div className="absolute inset-0 rounded-full border-4 border-red-500 opacity-20 animate-ping"/>
                        </div>
                    </div>

                    <div className="mb-6 text-gray-500 text-6xl font-bold">
                        {statusCode}
                    </div>

                    <h1 className="text-4xl md:text-5xl font-bold text-white mb-6">
                        {title}
                    </h1>

                    <p className="text-gray-400 mb-8 text-lg">
                        {message}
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

                        {showRefresh && (
                            <button
                                onClick={handleRetry}
                                disabled={isRetrying}
                                className="flex items-center justify-center gap-2 bg-transparent border border-gray-700 hover:border-gray-500 text-gray-300 hover:text-white px-6 py-3 rounded-md transition-all hover:scale-105 cursor-pointer disabled:opacity-50 disabled:hover:scale-100 disabled:hover:border-gray-700 disabled:hover:text-gray-300"
                            >
                                {isRetrying ? (
                                    <>
                                        <Spinner size="sm" className="mr-2"/>
                                        Retrying...
                                    </>
                                ) : (
                                    <>
                                        <RefreshCw size={18}/>
                                        Try again
                                    </>
                                )}
                            </button>
                        )}
                    </div>

                    {showContact && (
                        <div className="mt-12 text-gray-400">
                            <p className="mb-2">If the problem persists, please contact me.</p>
                            <Link
                                href="mailto:blog-support@dominicwild.com"
                                className="inline-flex items-center text-blue-400 hover:text-blue-300 transition-colors"
                            >
                                <Mail size={16} className="mr-2"/>
                                Contact Me
                            </Link>
                        </div>
                    )}
                </div>

                <StrobeLights/>
            </main>
        </div>
    )
}
