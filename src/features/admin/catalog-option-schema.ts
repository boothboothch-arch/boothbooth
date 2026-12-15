import { z } from 'zod'

const optionLabel = z.string().trim().min(1).max(80)

const variantAxisSchema = z.object({
  id: z.uuid(),
  name: optionLabel,
  values: z.array(z.object({ id: z.uuid(), label: optionLabel }))
    .min(1, '조합 항목마다 선택값을 하나 이상 등록해주세요.'),
})

const optionValueSchema = z.object({
  id: z.uuid(), label: z.string().trim(), priceDelta: z.number().int().min(0),
  sortOrder: z.number().int().min(0), active: z.boolean(),
  variantValues: z.record(z.uuid(), z.uuid()).optional(),
})

const optionGroupSchema = z.object({
  id: z.uuid(), name: optionLabel, selectionType: z.enum(['single', 'multiple']),
  required: z.boolean(), minSelections: z.number().int().min(0), maxSelections: z.number().int().min(1),
  sortOrder: z.number().int().min(0), active: z.boolean(),
  values: z.array(optionValueSchema).min(1, '선택값 또는 판매 조합을 하나 이상 등록해주세요.'),
  variantAxes: z.array(variantAxisSchema).min(1, '조합 항목을 하나 이상 등록해주세요.').optional(),
  displayAsButtons: z.boolean().optional(),
}).refine((group) => group.minSelections <= group.maxSelections, '최소 선택 수는 최대 선택 수보다 클 수 없습니다.')
  .refine((group) => Boolean(group.variantAxes) || !group.active || group.maxSelections <= group.values.filter((option) => option.active).length, '최대 선택 수는 사용 중인 선택값 수보다 클 수 없습니다.')
  .refine((group) => new Set(group.values.map((option) => option.id)).size === group.values.length, '선택값 식별자가 중복되었습니다.')
  .transform((group, ctx) => {
    const axes = group.variantAxes
    if (!axes) {
      for (const [index, option] of group.values.entries()) {
        if (option.variantValues) {
          ctx.issues.push({ code: 'custom', input: option, path: ['values', index, 'variantValues'], message: '일반 옵션에는 판매 조합을 설정할 수 없습니다.' })
        }
        if (!optionLabel.safeParse(option.label).success) {
          ctx.issues.push({ code: 'custom', input: option, path: ['values', index], message: '선택값 이름을 1~80자로 입력해주세요.' })
        }
      }
      return group
    }

    if (!group.active || group.selectionType !== 'single' || !group.required || group.minSelections !== 1 || group.maxSelections !== 1) {
      ctx.issues.push({ code: 'custom', input: group, message: '판매 조합은 한 개를 필수로 선택하도록 설정해주세요.' })
    }
    if (new Set(axes.map((axis) => axis.id)).size !== axes.length || new Set(axes.map((axis) => axis.name.toLowerCase())).size !== axes.length) {
      ctx.issues.push({ code: 'custom', input: axes, path: ['variantAxes'], message: '조합 항목이 중복되었습니다.' })
    }

    const valuesByAxis = new Map(axes.map((axis) => [axis.id, new Map(axis.values.map((value) => [value.id, value.label]))]))
    for (const [index, axis] of axes.entries()) {
      if (valuesByAxis.get(axis.id)?.size !== axis.values.length || new Set(axis.values.map((value) => value.label.toLowerCase())).size !== axis.values.length) {
        ctx.issues.push({ code: 'custom', input: axis, path: ['variantAxes', index, 'values'], message: '하나의 조합 항목에 같은 선택값이 중복되었습니다.' })
      }
    }

    const combinations = new Set<string>()
    const values = group.values.map((option, index) => {
      const selection = option.variantValues ?? {}
      const tuple = axes.map((axis) => selection[axis.id])
      const labels = axes.map((axis, axisIndex) => valuesByAxis.get(axis.id)?.get(tuple[axisIndex]))
      if (Object.keys(selection).length !== axes.length || labels.some((label) => label === undefined)) {
        ctx.issues.push({ code: 'custom', input: option, path: ['values', index, 'variantValues'], message: '각 판매 조합에 등록된 선택값을 항목마다 하나씩 지정해주세요.' })
        return option
      }

      const key = JSON.stringify(tuple)
      if (combinations.has(key)) {
        ctx.issues.push({ code: 'custom', input: option, path: ['values', index, 'variantValues'], message: '같은 판매 조합이 중복되었습니다.' })
      }
      combinations.add(key)
      return { ...option, label: labels.join(' · ') }
    })
    return { ...group, values }
  })

export const catalogOptionGroupsSchema = z.array(optionGroupSchema)
  .refine((groups) => new Set(groups.map((group) => group.id)).size === groups.length, '옵션 그룹 식별자가 중복되었습니다.')
  .superRefine((groups, ctx) => {
    const variantGroups = groups.filter((group) => group.variantAxes)
    if (variantGroups.length > 1) {
      ctx.addIssue({ code: 'custom', message: '상품마다 판매 조합 그룹은 하나만 등록할 수 있습니다.' })
    }
    const variantGroup = variantGroups[0]
    if (!variantGroup) return

    const variantIds = new Set(variantGroup.values.map((option) => option.id))
    if (groups.some((group) => group !== variantGroup && group.values.some((option) => variantIds.has(option.id)))) {
      ctx.addIssue({ code: 'custom', message: '판매 조합과 다른 옵션의 선택값 식별자가 중복되었습니다.' })
    }
  })
