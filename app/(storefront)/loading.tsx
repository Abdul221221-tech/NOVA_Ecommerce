export default function StorefrontLoading() {
  return (
    <section role="status" aria-live="polite" className="min-h-[65dvh] w-full max-w-[1600px] mx-auto px-4 md:px-8 py-8 flex flex-col gap-6">
      <div className="flex items-center gap-3 border-b border-border pb-5">
        <span className="text-2xl font-bold tracking-widest">NOVA</span>
        <span className="text-sm text-muted-foreground">Loading marketplace…</span>
      </div>
      <div aria-hidden="true" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 h-72 md:h-96 rounded-2xl bg-muted motion-safe:animate-pulse" />
        <div className="grid grid-rows-2 gap-4">
          <div className="h-32 md:h-auto rounded-2xl bg-muted motion-safe:animate-pulse" />
          <div className="h-32 md:h-auto rounded-2xl bg-muted motion-safe:animate-pulse" />
        </div>
      </div>
      <div aria-hidden="true" className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map(index => <div key={index} className="h-36 rounded-xl bg-muted motion-safe:animate-pulse" />)}
      </div>
      <p className="text-sm text-muted-foreground">Connecting to NOVA’s catalog. You can refresh if the connection takes too long.</p>
    </section>
  )
}
