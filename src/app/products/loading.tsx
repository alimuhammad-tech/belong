export default function ProductsLoading() {
  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <div className="h-[61px] border-b border-[#f5f0e6]/15 bg-[#0b0b0b]" />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-6 border-b border-[#111111]/15 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="h-3 w-20 animate-pulse bg-[#111111]/10" />
            <div className="h-8 w-44 animate-pulse bg-[#111111]/15" />
          </div>
          <div className="h-10 w-64 animate-pulse bg-[#111111]/10" />
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="border border-[#111111]/15 bg-[#ebe3d5]/60">
              <div className="aspect-[4/5] w-full animate-pulse bg-[#e6ddd0]" />
              <div className="space-y-2 p-5">
                <div className="h-3 w-16 animate-pulse bg-[#111111]/10" />
                <div className="h-5 w-40 animate-pulse bg-[#111111]/15" />
                <div className="h-4 w-20 animate-pulse bg-[#111111]/10" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
