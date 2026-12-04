"use client";

import {
  Banknote,
  Briefcase,
  Car,
  CircleEllipsis,
  Coffee,
  Coins,
  CreditCard,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  PiggyBank,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  Target,
  TrendingUp,
  Utensils,
  Wallet,
} from "lucide-react";

const ICON_MAP = {
  Banknote,
  Briefcase,
  Car,
  CircleEllipsis,
  Coffee,
  Coins,
  CreditCard,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  PiggyBank,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  Target,
  TrendingUp,
  Utensils,
  Wallet,
} as const;

export function IconBadge({
  name,
  color = "#10B981",
  size = 18,
  className = "",
}: {
  name: string;
  color?: string;
  size?: number;
  className?: string;
}) {
  const Icon = ICON_MAP[name as keyof typeof ICON_MAP] ?? Wallet;
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl shrink-0 ${className}`}
      style={{
        backgroundColor: `${color}1A`,
        color,
      }}
    >
      <Icon size={size} aria-hidden="true" />
    </span>
  );
}
