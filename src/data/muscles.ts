const primaryMuscle: Record<string, string> = {
  'pull-up': '背部', 'push-up': '胸部', 'backpack-row': '背部', 'lateral-raise': '肩部',
  'biceps-curl': '肱二头肌', 'triceps-extension': '肱三头肌', 'reverse-crunch': '核心',
  'backpack-squat': '股四头肌', 'single-leg-rdl': '腘绳肌', 'reverse-lunge': '股四头肌', 'single-leg-calf-raise': '小腿',
  'spaced-pull-up': '背部', 'overhead-press': '肩部', 'incline-push-up': '胸部', 'reverse-fly': '肩部', 'lean-away-raise': '肩部',
  'close-grip-push-up': '肱三头肌', 'hammer-curl': '肱二头肌', 'side-plank': '核心',
  'split-squat': '股四头肌', 'single-leg-bridge': '臀部', 'sliding-leg-curl': '腘绳肌', plank: '核心',
}

export function movementMuscle(id: string) {
  return Object.hasOwn(primaryMuscle, id) ? primaryMuscle[id] ?? '未归类' : '未归类'
}
