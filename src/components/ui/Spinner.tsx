export default function Spinner({ className = '' }: { className?: string }) {
  return (
    <div className={`animate-spin rounded-full border-4 border-gray-200 border-t-brand-600 ${className}`} />
  )
}
