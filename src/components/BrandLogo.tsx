export function BrandLogo() {
  return (
    <div className="flex items-center gap-3 min-w-0 shrink-0 select-none">
      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#111114] border border-white/[0.08] flex items-center justify-center shrink-0">
        <img
          src="/assets/aistudio/image_aaac9031.png"
          alt="IPL"
          className="w-6 h-6 object-contain brightness-0 invert opacity-90"
        />
      </div>

      <div className="min-w-0">
        <div className="font-display text-sm sm:text-base font-extrabold tracking-[-0.015em] text-[#FAFAFA] leading-none whitespace-nowrap">
          THE BIDDING ROOM
        </div>
        <div className="text-[11px] text-[#A1A1AA] leading-none mt-1 whitespace-nowrap">
          Make the smart move.
        </div>
      </div>
    </div>
  );
}
