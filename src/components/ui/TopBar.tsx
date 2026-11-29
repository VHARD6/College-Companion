import { ArrowLeft, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

interface Props {
  title: string
  showBack?: boolean
  showLogout?: boolean
  onBack?: () => void
}

export default function TopBar({ title, showBack = false, showLogout = false, onBack }: Props) {
  const navigate = useNavigate()
  const { signOut, profile } = useAuth()

  return (
    <header className="sticky top-0 z-10 bg-white border-b border-brand-100 px-3 py-2 flex items-center gap-2 min-h-[56px]">
      {showBack && (
        <button
          type="button"
          onClick={onBack ?? (() => navigate(-1))}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-brand-50 text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 transition-colors"
          aria-label="Go back"
        >
          <ArrowLeft size={20} />
        </button>
      )}
      <h1 className="flex-1 text-lg font-semibold text-gray-900 truncate px-1">{title}</h1>
      {showLogout && profile && (
        <div className="flex items-center gap-1">
          <span className="text-xs text-gray-500 hidden sm:block pr-1">{profile.name}</span>
          <button
            type="button"
            onClick={signOut}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-brand-50 text-gray-600 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={18} />
          </button>
        </div>
      )}
    </header>
  )
}
