export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-8">
      <div className="rounded-full border border-white/10 bg-[#1D1D1F]/92 px-4 py-2 text-xs font-medium tracking-[-0.01em] text-white shadow-lg dark:border-black/10 dark:bg-[#F5F5F7]/95 dark:text-[#1D1D1F]">
        {message}
      </div>
    </div>
  );
}
