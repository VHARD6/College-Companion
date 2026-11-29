interface Props {
  children: React.ReactNode
  className?: string
  onClick?: () => void
}

export default function Card({ children, className = '', onClick }: Props) {
  const baseClass = `bg-white rounded-2xl shadow-sm border border-gray-100 p-4 ${className}`

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full text-left cursor-pointer active:scale-[0.98] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 ${baseClass}`}
      >
        {children}
      </button>
    )
  }

  return <div className={baseClass}>{children}</div>
}
