import Image from "next/image";

type LogoProps = {
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  priority?: boolean;
};

const SIZE_MAP: Record<NonNullable<LogoProps["size"]>, { w: number; h: number }> = {
  sm: { w: 96, h: 32 },
  md: { w: 132, h: 44 },
  lg: { w: 200, h: 67 },
  xl: { w: 320, h: 107 },
};

export function Logo({ size = "md", className = "", priority = false }: LogoProps) {
  const { w, h } = SIZE_MAP[size];
  return (
    <Image
      src="/logo.png"
      alt="workr"
      width={w}
      height={h}
      priority={priority}
      className={`select-none ${className}`}
      style={{ width: w, height: "auto" }}
    />
  );
}
