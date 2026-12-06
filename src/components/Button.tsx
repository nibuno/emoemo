import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  children: ReactNode;
}

const BASE =
  "font-bold " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 dark:focus-visible:outline-gray-100 " +
  "unavailable:cursor-not-allowed";

/** primary と secondary は押すと 2px 沈んでつぶれ、離すとばねのように戻る。 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-gray-900 text-white shadow-[0_2px_0_rgb(0_0_0/0.3)] group-hover:bg-gray-800 " +
    "spring-press group-enabled:group-active:shadow-none " +
    "group-unavailable:bg-gray-100 group-unavailable:text-gray-400 group-unavailable:shadow-none " +
    // 背景が暗いと影が見えないので、縁と下の厚みを明るい色で出す
    "dark:shadow-[0_2px_0_rgb(255_255_255/0.15)] dark:ring-1 dark:ring-white/20 " +
    "dark:group-unavailable:bg-gray-800 dark:group-unavailable:text-gray-500 dark:group-unavailable:ring-0",
  secondary:
    "bg-white text-gray-900 shadow-[inset_0_0_0_1.5px_#d1d5db,0_2px_0_#e5e7eb] group-hover:bg-gray-50 " +
    "spring-press group-enabled:group-active:shadow-[inset_0_0_0_1.5px_#d1d5db] " +
    "group-disabled:bg-gray-100 group-disabled:text-gray-400 group-disabled:shadow-none " +
    "dark:bg-gray-900 dark:text-gray-100 dark:shadow-[inset_0_0_0_1.5px_#4b5563,0_2px_0_#1f2937] dark:group-hover:bg-gray-800 " +
    "dark:group-enabled:group-active:shadow-[inset_0_0_0_1.5px_#4b5563] " +
    "dark:group-disabled:bg-gray-800 dark:group-disabled:text-gray-500",
  ghost:
    "motion-safe:transition-colors duration-100 bg-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900 " +
    "disabled:bg-transparent disabled:text-gray-300 " +
    "dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100 dark:disabled:text-gray-600",
};

const SIZES = {
  sm: { shape: "min-h-8 rounded-lg text-sm", padding: "px-2.5" },
  md: { shape: "min-h-10 rounded-xl text-sm", padding: "px-4" },
  lg: { shape: "min-h-13 rounded-2xl text-base", padding: "px-6" },
};

function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  type = "button",
  className = "",
  children,
  style,
  ...rest
}: ButtonProps) {
  const { shape, padding } = SIZES[size];
  const layout = "inline-flex items-center justify-center gap-2";
  const ghost = variant === "ghost";
  const { backgroundColor, ...buttonStyle } = style ?? {};

  return (
    <button
      {...rest}
      type={type}
      style={ghost ? style : buttonStyle}
      className={`${BASE} ${shape} ${ghost ? `${layout} ${padding} ${VARIANTS.ghost}` : "group inline-grid"} ${fullWidth ? "w-full" : ""} ${className}`}
    >
      {ghost ? children : (
        <span className={`pointer-events-none ${layout} ${padding} rounded-[inherit] ${VARIANTS[variant]}`} style={{ backgroundColor }}>
          {children}
        </span>
      )}
    </button>
  );
}

export default Button;
