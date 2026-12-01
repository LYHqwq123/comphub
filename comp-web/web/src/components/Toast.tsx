export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-8">
      <div className="rounded-full border border-white/30 bg-slate-900/80 px-4 py-2 text-xs font-semibold text-white shadow-glass backdrop-blur-xl dark:border-white/25 dark:bg-white/85 dark:text-slate-900">
        {message}
      </div>
    </div>
  );
}
