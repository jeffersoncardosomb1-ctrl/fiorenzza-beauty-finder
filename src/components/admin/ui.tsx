import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { errorMessage } from "@/lib/admin";
import { STATUS_LABEL } from "@/lib/format";
import type { ProductStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl">{title}</h1>
        {description && (
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Panel({
  title,
  children,
  className,
  aside,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
  aside?: ReactNode;
}) {
  return (
    <section className={cn("border bg-card p-4 sm:p-6", className)}>
      {title && (
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="font-display text-xl">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="border border-dashed border-beige px-6 py-14 text-center">
      <p className="font-display text-xl">{title}</p>
      {children && (
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{children}</p>
      )}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function Loading({ label = "Carregando" }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 py-16 text-sm text-muted-foreground"
    >
      <Loader2 className="size-5 animate-spin text-gold" /> {label}
    </div>
  );
}

export function QueryError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <Notice
      tone="error"
      action={
        <Button size="sm" variant="outline" onClick={retry}>
          Tentar de novo
        </Button>
      }
    >
      {errorMessage(error)}
    </Notice>
  );
}

export function Notice({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: "info" | "error";
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "note"}
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-3 border p-4 text-sm",
        tone === "error" ? "border-destructive/40 bg-destructive/5" : "border-gold/60 bg-secondary",
      )}
    >
      <AlertCircle
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "error" ? "text-destructive" : "text-gold-deep",
        )}
      />
      <div className="min-w-0 flex-1 basis-56">
        {title && <p className="font-medium">{title}</p>}
        <div className="text-pretty">{children}</div>
      </div>
      {action}
    </div>
  );
}

const STATUS_STYLE: Record<ProductStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  pending_review: "bg-gold/25 text-ink",
  published: "bg-ink text-ivory",
  archived: "border border-beige text-muted-foreground",
};
export const StatusBadge = ({ status }: { status: ProductStatus }) => (
  <span
    className={cn(
      "inline-block whitespace-nowrap px-2 py-0.5 text-xs font-medium",
      STATUS_STYLE[status],
    )}
  >
    {STATUS_LABEL[status]}
  </span>
);

export function BusyButton({
  busy,
  children,
  disabled,
  ...props
}: React.ComponentProps<typeof Button> & { busy: boolean }) {
  return (
    <Button {...props} disabled={busy || disabled} aria-busy={busy}>
      {busy && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}

export function Confirm({
  trigger,
  title,
  description,
  confirm,
  onConfirm,
  destructive = false,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  confirm: string;
  onConfirm: () => void;
  destructive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-xl font-normal">{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className={destructive ? buttonVariants({ variant: "destructive" }) : undefined}
          >
            {confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export const nativeSelect =
  "h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50";

/** Mutação padrão do painel: avisa o resultado e atualiza as listas afetadas. */
export function useAction<V = void, R = unknown>(
  run: (variables: V) => Promise<R>,
  options: {
    success?: string | ((result: R) => string);
    keys?: string[];
    onSuccess?: (result: R, variables: V) => void;
    /** A própria tela mostra o erro: dispensa o toast. */
    inlineError?: boolean;
  } = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (result, variables) => {
      for (const key of options.keys ?? []) void queryClient.invalidateQueries({ queryKey: [key] });
      const message =
        typeof options.success === "function" ? options.success(result) : options.success;
      if (message) toast.success(message);
      options.onSuccess?.(result, variables);
    },
    onError: (error) => {
      if (!options.inlineError) toast.error(errorMessage(error));
    },
  });
}

/** Converte entre timestamptz e <input type="datetime-local"> no fuso do aparelho. */
export function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);
