export default function ProductDetailLoading() {
  return (
    <div className="min-h-screen bg-[#f3ede3] text-[#111111]">
      <div className="h-[61px] border-b border-[#f5f0e6]/15 bg-[#0b0b0b]" />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-4 w-36 animate-pulse bg-[#111111]/10" />
        <div className="mt-6 grid items-start gap-10 lg:grid-cols-12">
          <div className="flex flex-col-reverse gap-4 sm:flex-row lg:col-span-7">
            <div className="flex gap-3 sm:w-20 sm:flex-col">
              <div className="aspect-[4/5] w-16 animate-pulse bg-[#e6ddd0] sm:w-full" />
              <div className="aspect-[4/5] w-16 animate-pulse bg-[#e6ddd0] sm:w-full" />
            </div>
            <div className="aspect-[4/5] w-full flex-1 animate-pulse border border-[#111111]/15 bg-[#e6ddd0]" />
          </div>
          <div className="space-y-4 lg:col-span-5">
            <div className="h-3 w-28 animate-pulse bg-[#111111]/10" />
            <div className="h-9 w-3/4 animate-pulse bg-[#111111]/15" />
            <div className="h-6 w-28 animate-pulse bg-[#111111]/15" />
            <div className="h-20 w-full animate-pulse bg-[#111111]/10" />
            <div className="h-12 w-full animate-pulse bg-[#111111]/15" />
          </div>
        </div>
      </main>
    </div>
  );
}
