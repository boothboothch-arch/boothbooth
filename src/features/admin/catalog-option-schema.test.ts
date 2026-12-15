import { describe, expect, it } from 'vitest'
import { catalogOptionGroupsSchema } from './catalog-option-schema'

const audience = {
  id: crypto.randomUUID(),
  name: '대상',
  values: [{ id: crypto.randomUUID(), label: '아동' }, { id: crypto.randomUUID(), label: '성인' }],
}
const size = {
  id: crypto.randomUUID(),
  name: '사이즈',
  values: [{ id: crypto.randomUUID(), label: '110' }, { id: crypto.randomUUID(), label: 'XS' }],
}
const firstCombination = {
  id: crypto.randomUUID(), label: '이전 옵션 이름', priceDelta: 1500, sortOrder: 0, active: true,
  variantValues: { [audience.id]: audience.values[0].id, [size.id]: size.values[0].id },
}
const variantGroup = {
  id: crypto.randomUUID(), name: '의류 옵션', selectionType: 'single', required: true,
  minSelections: 1, maxSelections: 1, sortOrder: 0, active: true,
  variantAxes: [audience, size], values: [firstCombination],
}
const legacyOption = { id: crypto.randomUUID(), label: '앞면', priceDelta: 0, sortOrder: 0, active: true }
const legacyGroup = {
  id: crypto.randomUUID(), name: '인쇄 방식', selectionType: 'multiple', required: false,
  minSelections: 0, maxSelections: 1, sortOrder: 1, active: true, values: [legacyOption],
}

describe('catalog option group validation', () => {
  it('keeps the explicit combinations only, with stable IDs and labels from the axes', () => {
    const [parsedVariant, parsedLegacy] = catalogOptionGroupsSchema.parse([variantGroup, legacyGroup])

    expect(parsedVariant.values).toEqual([{ ...firstCombination, label: '아동 · 110' }])
    expect(parsedLegacy).toEqual(legacyGroup)
  })

  it('supports leaving a product configured with all combinations stopped', () => {
    const stoppedCombination = { ...firstCombination, active: false }
    const [group] = catalogOptionGroupsSchema.parse([{ ...variantGroup, values: [stoppedCombination] }])

    expect(group.values[0]).toMatchObject({ id: firstCombination.id, active: false, priceDelta: 1500 })
  })

  it('rejects duplicate combinations even when selection keys are submitted in a different order', () => {
    const duplicate = {
      ...firstCombination, id: crypto.randomUUID(), active: false,
      variantValues: { [size.id]: size.values[0].id, [audience.id]: audience.values[0].id },
    }
    const result = catalogOptionGroupsSchema.safeParse([{ ...variantGroup, values: [firstCombination, duplicate] }])

    expect(result.error?.issues[0].message).toBe('같은 판매 조합이 중복되었습니다.')
  })

  it.each([
    { [audience.id]: audience.values[0].id },
    { [audience.id]: audience.values[0].id, [size.id]: audience.values[1].id },
    { [audience.id]: audience.values[0].id, [crypto.randomUUID()]: size.values[0].id },
  ])('rejects an incomplete or unregistered selection', (variantValues) => {
    const result = catalogOptionGroupsSchema.safeParse([{ ...variantGroup, values: [{ ...firstCombination, variantValues }] }])

    expect(result.success).toBe(false)
  })

  it('rejects another option claiming an existing variant ID or a second variant group', () => {
    const collidingGroup = { ...legacyGroup, values: [{ ...legacyOption, id: firstCombination.id }] }
    const extraVariantGroup = { ...variantGroup, id: crypto.randomUUID(), values: [{ ...firstCombination, id: crypto.randomUUID() }] }

    expect(catalogOptionGroupsSchema.safeParse([variantGroup, collidingGroup]).success).toBe(false)
    expect(catalogOptionGroupsSchema.safeParse([variantGroup, extraVariantGroup]).success).toBe(false)
  })
})
