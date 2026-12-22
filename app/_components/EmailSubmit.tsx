"use client"
import {Input} from "@/components/ui/input";
import {Button} from "@/components/ui/button";
import React, {useState, useRef, useEffect} from "react";
import {submitEmail} from "@/server/dynamo";
import {Send, CheckCircle, AlertCircle, Loader2} from "lucide-react";

export function EmailSubmit() {
    const [email, setEmail] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState("");
    const [focused, setFocused] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const formRef = useRef<HTMLFormElement>(null);

    useEffect(() => {
        if (submitted) {
            const timer = setTimeout(() => {
                setSubmitted(false);
                setEmail("");
            }, 5000);
            return () => clearTimeout(timer);
        }
    }, [submitted]);

    useEffect(() => {
        if (error) {
            const timer = setTimeout(() => {
                setError("");
            }, 5000);
            return () => clearTimeout(timer);
        }
    }, [error]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email || submitting) return;

        setSubmitting(true);
        setError("");

        try {
            const result = await submitEmail(email);
            if (result.success) {
                setSubmitted(true);
            } else {
                setError(result.error || "An unknown error occurred.");
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "An unknown error occurred.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleFocus = () => setFocused(true);
    const handleBlur = () => setFocused(false);

    const sendDisabled = submitting || submitted || !email;
    return (
        <div className="w-full max-w-md mx-auto mt-4">
            <form
                ref={formRef}
                className="relative flex flex-col space-y-2"
                onSubmit={handleSubmit}
            >
                <div className="relative flex items-center">
                    <div
                        className={`relative flex-1 group transition-transform duration-200 ${focused ? "scale-[1.02]" : "scale-100"}`}
                    >
                        <Input
                            ref={inputRef}
                            type="email"
                            name="email"
                            placeholder="Your email address"
                            className={`pr-10 border-2 transition-all duration-300 ${focused
                                ? "border-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.3)]"
                                : "border-gray-700 hover:border-gray-500"
                            } ${error ? "border-red-500" : ""} ${submitted ? "border-green-500" : ""}`}
                            onChange={(e) => setEmail(e.target.value)}
                            value={email}
                            onFocus={handleFocus}
                            onBlur={handleBlur}
                            disabled={submitting || submitted}
                            required
                        />
                        {submitted && (
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-green-500">
                                <CheckCircle size={18}/>
                            </div>
                        )}
                        {error && (
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500">
                                <AlertCircle size={18}/>
                            </div>
                        )}
                    </div>

                    <div
                        className={`ml-3 transition-transform duration-150 ${sendDisabled ? "cursor-not-allowed" : "cursor-pointer hover:scale-105 active:scale-95"}`}
                    >
                        <Button
                            className="relative overflow-hidden group cursor-pointer"
                            variant={submitted ? "default" : "secondary"}
                            type="submit"
                            disabled={sendDisabled}
                        >
                            {submitting ? (
                                <div className="relative z-10 flex items-center">
                                    <Loader2 className="mr-1 h-4 w-4 animate-spin"/>
                                    <span>Sending</span>
                                </div>
                            ) : submitted ? (
                                <div className="relative z-10 flex items-center">
                                    <CheckCircle className="mr-1 h-4 w-4"/>
                                    <span>Sent</span>
                                </div>
                            ) : (
                                <div className="relative z-10 flex items-center">
                                    <Send className="mr-1 h-4 w-4 group-hover:-translate-x-1 transition-transform"/>
                                    <span>Subscribe</span>
                                </div>
                            )}

                            {!submitted && !submitting && (
                                <div
                                    className="absolute inset-0 bg-blue-500 z-0 -translate-x-full group-hover:translate-x-0 transition-transform duration-300 ease-in-out"
                                />
                            )}
                        </Button>
                    </div>
                </div>

                <div className="h-6 relative">
                    {error && (
                        <div className="absolute inset-0 text-red-500 text-sm flex items-center">
                            <AlertCircle className="mr-1 h-4 w-4"/>
                            <span>{error}</span>
                        </div>
                    )}

                    {submitted && !error && (
                        <div className="absolute inset-0 text-green-500 text-sm flex items-center">
                            <CheckCircle className="mr-1 h-4 w-4"/>
                            <span>Thank you! Confirmation email sent.</span>
                        </div>
                    )}
                </div>
            </form>
        </div>
    );
}