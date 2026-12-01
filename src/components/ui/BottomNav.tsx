import { NavLink } from 'react-router-dom'
import { Home, BookOpen, Calendar, BarChart2, Users, Settings, ClipboardCheck } from 'lucide-react'
import type { Role } from '../../types'

interface NavItem {
  to: string
  icon: React.ReactNode
  label: string
}

const studentNav: NavItem[] = [
  { to: '/student',           icon: <Home size={22} />,     label: 'Home' },
  { to: '/student/attendance',icon: <BookOpen size={22} />, label: 'Attendance' },
  { to: '/student/timetable', icon: <Calendar size={22} />, label: 'Timetable' },
]

const professorNav: NavItem[] = [
  { to: '/professor',         icon: <Home size={22} />,           label: 'Home' },
  { to: '/professor/mark',    icon: <ClipboardCheck size={22} />, label: 'Mark Attendance' },
  { to: '/professor/reports', icon: <BarChart2 size={22} />,      label: 'Reports' },
]

const adminNav: NavItem[] = [
  { to: '/admin',             icon: <Home size={22} />,      label: 'Dashboard' },
  { to: '/admin/users',       icon: <Users size={22} />,     label: 'Users' },
  { to: '/admin/structure',   icon: <BookOpen size={22} />,  label: 'Structure' },
  { to: '/admin/settings',    icon: <Settings size={22} />,  label: 'Settings' },
]

const navByRole: Record<Role, NavItem[]> = {
  student:   studentNav,
  professor: professorNav,
  admin:     adminNav,
}

export default function BottomNav({ role }: { role: Role }) {
  const items = navByRole[role]

  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-brand-100 z-30 shadow-lg transition-all"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      <div className="max-w-4xl mx-auto flex w-full">
        {items.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to.split('/').length <= 2} // only exact match on root paths
            className={({ isActive }) =>
              `flex-1 min-h-[52px] flex flex-col items-center justify-center py-1.5 px-1 text-center text-xs gap-0.5 transition-colors active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500
               ${isActive ? 'text-brand-600 font-semibold' : 'text-gray-500 hover:text-gray-700'}`
            }
          >
            {item.icon}
            <span className="text-xs truncate max-w-full leading-tight font-medium">
              {item.label}
            </span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
