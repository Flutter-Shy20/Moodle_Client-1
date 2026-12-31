import { cn } from "@/lib/utils";

/** Une touche du clavier (« Ctrl », « K ») */
function Kbd({ className, ...props }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] border border-current/25 bg-current/10 px-1 font-sans text-[11px] font-semibold leading-none",
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
