import { cn } from "@/lib/utils"

type SpinnerProps = {
    size?: "sm" | "md" | "lg" | "xl"
    variant?: "primary" | "secondary" | "subtle"
    className?: string
}

export function Spinner({ size = "md", variant = "primary", className }: SpinnerProps) {
    const sizeClasses = {
        sm: "h-4 w-4",
        md: "h-8 w-8",
        lg: "h-12 w-12",
        xl: "h-16 w-16",
    }

    const variantClasses = {
        primary: "text-blue-500",
        secondary: "text-purple-500",
        subtle: "text-gray-500",
    }

    return (
        <div className={cn("relative", sizeClasses[size], className)}>
            <div
                className={cn(
                    "absolute inset-0 rounded-full border-2 border-t-transparent border-b-transparent animate-spin",
                    variantClasses[variant],
                )}
            />
            <div
                className={cn(
                    "absolute inset-1 rounded-full border-2 border-l-transparent border-r-transparent opacity-70 animate-spin-reverse",
                    variantClasses[variant],
                )}
            />
            <div className={cn("absolute inset-0 flex items-center justify-center", variantClasses[variant])}>
                <div className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
            </div>
        </div>
    )
}
