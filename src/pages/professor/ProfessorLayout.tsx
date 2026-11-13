import { Outlet } from 'react-router-dom'
import BottomNav from '../../components/ui/BottomNav'

export default function ProfessorLayout() {
  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-gray-50 flex flex-col"
      style={{
        paddingBottom: 'calc(4.25rem + env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      <div className="w-full max-w-4xl mx-auto flex-1 flex flex-col">
        <Outlet />
      </div>
      <BottomNav role="professor" />
    </div>
  )
}
