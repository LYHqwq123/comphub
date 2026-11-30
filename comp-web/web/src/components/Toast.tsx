export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 md:bottom-8">
      <div className="rounded-full bg-stone-900/92 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-sm dark:bg-stone-100/95 dark:text-stone-900">
        {message}
      </div>
    </div>
  );
}
