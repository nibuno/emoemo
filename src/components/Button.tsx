import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  children: ReactNode;
}

const BASE =
  "inline-flex items-center justify-center gap-2 font-bold " +
  "transition-[background-color,box-shadow,transform] duration-100 " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 " +
  "disabled:cursor-not-allowed";

/** 押すと2px沈む手触りを全ボタンで共通にする */
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-gray-900 text-white shadow-[0_2px_0_rgb(0_0_0/0.3)] hover:bg-gray-800 " +
    "active:translate-y-0.5 active:shadow-none " +
    "disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none",
  secondary:
    "bg-white text-gray-900 shadow-[inset_0_0_0_1.5px_#d1d5db,0_2px_0_#e5e7eb] hover:bg-gray-50 " +
    "active:translate-y-0.5 active:shadow-[inset_0_0_0_1.5px_#d1d5db] " +
    "disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none",
  ghost:
    "bg-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900 " +
    "disabled:bg-transparent disabled:text-gray-300",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-8 rounded-lg px-2.5 text-sm",
  md: "min-h-10 rounded-xl px-4 text-sm",
  lg: "min-h-13 rounded-2xl px-6 text-base",
};

function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

export default Button;
