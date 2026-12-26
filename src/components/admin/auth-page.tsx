import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="hidden bg-brand p-12 text-foreground lg:flex lg:flex-col lg:justify-between">
        <BrandLogo />
        <p className="max-w-sm font-display text-4xl leading-tight">Fotografe, revise, publique.</p>
      </div>
      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <BrandLogo className="mb-12 lg:hidden" />
          <h1 className="font-display text-3xl">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}
