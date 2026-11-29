import { useState } from 'react'
import { Calculator, Minus, Plus, RotateCcw } from 'lucide-react'
import { calcWhatIfSummary } from '../../lib/attendance'

interface WhatIfSimulatorCardProps {
  attended: number
  held: number
  currentPercent: number | null
  threshold: number
}

const MAX_SIMULATED_CLASSES = 30

export default function WhatIfSimulatorCard({
  attended,
  held,
  currentPercent,
  threshold,
}: WhatIfSimulatorCardProps) {
  const [addAttend, setAddAttend] = useState(0)
  const [addSkip, setAddSkip] = useState(0)

  const hasChanges = addAttend > 0 || addSkip > 0
  const sim = calcWhatIfSummary(attended, held, addAttend, addSkip, threshold)

  const delta =
    sim.projectedPercent !== null && currentPercent !== null
      ? Math.round((sim.projectedPercent - currentPercent) * 10) / 10
      : null

  const statusColors: Record<string, string> = {
    safe: 'text-green-600 bg-green-50 border-green-200',
    warning: 'text-amber-700 bg-amber-50 border-amber-200',
    danger: 'text-red-600 bg-red-50 border-red-200',
    unknown: 'text-gray-600 bg-gray-50 border-gray-200',
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-brand-50 text-brand-600">
            <Calculator size={16} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900">What-If Simulator</h2>
            <p className="text-xs text-gray-500">Preview your attendance before skipping or attending</p>
          </div>
        </div>
        {hasChanges && (
          <button
            type="button"
            onClick={() => {
              setAddAttend(0)
              setAddSkip(0)
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-800 px-2 py-1 rounded-lg hover:bg-brand-50 transition-colors"
          >
            <RotateCcw size={12} />
            Reset
          </button>
        )}
      </div>

      {/* Steppers */}
      <div className="grid grid-cols-2 gap-3">
        <StepperControl
          label="Attend next"
          value={addAttend}
          accent="green"
          onDecrement={() => setAddAttend(v => Math.max(0, v - 1))}
          onIncrement={() => setAddAttend(v => Math.min(MAX_SIMULATED_CLASSES, v + 1))}
        />
        <StepperControl
          label="Skip next"
          value={addSkip}
          accent="red"
          onDecrement={() => setAddSkip(v => Math.max(0, v - 1))}
          onIncrement={() => setAddSkip(v => Math.min(MAX_SIMULATED_CLASSES, v + 1))}
        />
      </div>

      {/* Projection output */}
      <div className={`rounded-xl border p-3.5 transition-colors ${statusColors[sim.status]}`}>
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-medium opacity-80">Projected Attendance</p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-black">
                {sim.projectedPercent !== null ? `${sim.projectedPercent}%` : '--'}
              </span>
              <span className="text-xs font-medium opacity-80">
                ({sim.projectedAttended}/{sim.projectedHeld})
              </span>
            </div>
          </div>

          {delta !== null && hasChanges && (
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/70">
              {delta > 0 ? `+${delta}%` : `${delta}%`}
            </span>
          )}
        </div>

        {sim.projectedHeld > 0 && (
          <p className="text-xs mt-2 font-medium">
            {sim.status === 'safe'
              ? `You will still be able to skip ${sim.skippableAfter} more class${sim.skippableAfter !== 1 ? 'es' : ''}.`
              : `You would need ${sim.neededAfter} consecutive class${sim.neededAfter !== 1 ? 'es' : ''} to reach ${threshold}%.`}
          </p>
        )}
      </div>
    </div>
  )
}

function StepperControl({
  label,
  value,
  accent,
  onDecrement,
  onIncrement,
}: {
  label: string
  value: number
  accent: 'green' | 'red'
  onDecrement: () => void
  onIncrement: () => void
}) {
  const pillBg = accent === 'green' ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'
  const valColor = accent === 'green' ? 'text-green-700' : 'text-red-700'

  return (
    <div className={`rounded-xl border p-3 ${pillBg}`}>
      <p className="text-xs font-medium text-gray-700 mb-2">{label}</p>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={value <= 0}
          onClick={onDecrement}
          className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-700 disabled:opacity-40 hover:bg-gray-50 active:scale-95 transition"
        >
          <Minus size={14} />
        </button>
        <span className={`text-lg font-bold tabular-nums ${valColor}`}>{value}</span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={value >= MAX_SIMULATED_CLASSES}
          onClick={onIncrement}
          className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-700 disabled:opacity-40 hover:bg-gray-50 active:scale-95 transition"
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  )
}
