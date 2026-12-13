import { Activity, Footprints, Grip, Timer, Zap } from 'lucide-react'

const icons = {
  'push-up': Activity, plank: Timer, 'dead-bug': Zap, squat: Footprints, hang: Grip, 'calf-raise': Activity,
}

export function ChallengeIcon({ id, size = 18 }: { id: string; size?: number }) {
  const Icon = icons[id as keyof typeof icons] ?? Activity
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />
}
