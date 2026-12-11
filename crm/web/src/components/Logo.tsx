// Marca no mesmo desenho do círculo verde e amarelo da referência
export default function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-label="AI Makers Club">
      <circle cx="20" cy="20" r="20" fill="#3E7D1E" />
      <circle cx="20" cy="20" r="13.5" fill="#080807" />
      <path d="M20 9.5 L29 27 H24.6 L20 17.8 L15.4 27 H11 Z" fill="#D9E322" />
      <circle cx="20" cy="24.2" r="2.1" fill="#D9E322" />
    </svg>
  );
}
