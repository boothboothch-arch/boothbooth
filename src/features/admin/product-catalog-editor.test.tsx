import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProductCatalogEditor, type CatalogProduct } from './product-catalog-editor'

vi.mock('./actions', () => ({ saveProductAction: vi.fn(), removeProductAction: vi.fn() }))
afterEach(cleanup)

function testProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    name: '생일티셔츠', description: '', itemType: 'shirt', unitPrice: 42000, stockLimit: null,
    sortOrder: 0, active: true, soldCount: 0, optionGroups: [],
    customizationConfig: { initialEnabled: true, birthDateEnabled: false, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
    ...overrides,
  }
}

function optionGroups(container: HTMLElement): CatalogProduct['optionGroups'] {
  return JSON.parse((container.querySelector('input[name="optionGroups"]') as HTMLInputElement).value)
}

function addAxisValues(name: string, text: string) {
  const input = screen.getByLabelText(name + ' 값 추가')
  fireEvent.change(input, { target: { value: text } })
  fireEvent.click(within(input.closest('details')!).getByRole('button', { name: '값 추가' }))
}

it('saves the birth date input switch with the product customization settings above option groups', () => {
  const product = testProduct()
  const { container } = render(<ProductCatalogEditor saleId={crypto.randomUUID()} product={product} />)
  const checkbox = screen.getByRole('checkbox', { name: '생년월일 입력' })
  const config = () => JSON.parse((container.querySelector('input[name="customizationConfig"]') as HTMLInputElement).value)
  expect(checkbox).not.toBeChecked()
  fireEvent.click(checkbox)
  expect(config()).toMatchObject({ initialEnabled: true, birthDateEnabled: true, stickerEnabled: false })
  fireEvent.click(checkbox)
  expect(config().birthDateEnabled).toBe(false)
})

it('registers a scoped batch of sizes and ignores existing combinations on repeated entry', () => {
  const { container } = render(<ProductCatalogEditor saleId={crypto.randomUUID()} product={testProduct()} />)
  fireEvent.click(screen.getByRole('button', { name: '판매 조합 추가' }))
  fireEvent.click(screen.getByRole('button', { name: '의류 양식 사용' }))
  addAxisValues('대상', '아동, 성인')
  addAxisValues('의류 종류', '반팔, 긴팔 나그랑')
  addAxisValues('색상', '흰색')

  const group = () => optionGroups(container)[0]
  const [audience, garment, color, size] = group().variantAxes!
  const bulk = within(screen.getByRole('heading', { name: '조합 일괄 추가' }).parentElement!)
  fireEvent.change(bulk.getByRole('combobox', { name: '대상' }), { target: { value: audience.values[0].id } })
  fireEvent.change(bulk.getByRole('combobox', { name: '의류 종류' }), { target: { value: garment.values[0].id } })
  fireEvent.change(bulk.getByRole('combobox', { name: '색상' }), { target: { value: color.values[0].id } })
  fireEvent.change(bulk.getByLabelText('사이즈 입력'), { target: { value: '110, 120\n130' } })
  fireEvent.click(bulk.getByRole('button', { name: '3개 조합 추가' }))

  const firstBatch = group().values
  expect(firstBatch.map((value) => value.label)).toEqual(['아동 · 반팔 · 흰색 · 110', '아동 · 반팔 · 흰색 · 120', '아동 · 반팔 · 흰색 · 130'])
  expect(firstBatch[0].variantValues).toEqual({
    [audience.id]: audience.values[0].id,
    [garment.id]: garment.values[0].id,
    [color.id]: color.values[0].id,
    [size.id]: group().variantAxes![3].values[0].id,
  })
  fireEvent.change(bulk.getByLabelText('사이즈 입력'), { target: { value: '110, 110, 130, 140' } })
  expect(bulk.getByText('새 조합 1개 · 이미 등록 2개')).toBeInTheDocument()
  fireEvent.click(bulk.getByRole('button', { name: '1개 조합 추가' }))
  expect(group().values).toHaveLength(4)
  expect(group().values.slice(0, 3)).toEqual(firstBatch)
})

it('keeps existing option identities, prices and status when choosing attributes for a converted option group', () => {
  const values = [
    { id: crypto.randomUUID(), label: '아동 반팔 110', priceDelta: 500, sortOrder: 0, active: true },
    { id: crypto.randomUUID(), label: '아동 반팔 120', priceDelta: 900, sortOrder: 1, active: false },
  ]
  const initialGroup = {
    id: crypto.randomUUID(), name: '의류 타입 및 사이즈', sortOrder: 0, active: true,
    selectionType: 'single' as const, required: true, minSelections: 1, maxSelections: 1, values,
  }
  const product = testProduct({ id: crypto.randomUUID(), optionGroups: [initialGroup] })
  const { container } = render(<ProductCatalogEditor saleId={crypto.randomUUID()} product={product} />)
  fireEvent.click(screen.getByRole('button', { name: '판매 조합으로 전환' }))
  fireEvent.click(screen.getByRole('button', { name: '항목 추가' }))
  fireEvent.change(screen.getByLabelText('선택 항목 1 이름'), { target: { value: '사이즈' } })
  addAxisValues('사이즈', '110,120')

  const [axis] = optionGroups(container)[0].variantAxes!
  for (const value of axis.values) {
    const firstUnassigned = screen.getAllByRole('combobox', { name: '사이즈' })[0]
    fireEvent.change(firstUnassigned, { target: { value: value.id } })
  }

  expect(optionGroups(container)[0]).toMatchObject({
    id: initialGroup.id,
    values: values.map((value, index) => ({ ...value, variantValues: { [axis.id]: axis.values[index].id } })),
  })
  expect(screen.queryByText(/선택 항목이 미지정된 조합/)).not.toBeInTheDocument()
})

it('copies a saved batch with its prices and availability without repurposing saved option identities', async () => {
  const audience = { id: crypto.randomUUID(), name: '대상', values: [
    { id: crypto.randomUUID(), label: '아동' }, { id: crypto.randomUUID(), label: '성인' },
  ] }
  const size = { id: crypto.randomUUID(), name: '사이즈', values: [
    { id: crypto.randomUUID(), label: 'S' }, { id: crypto.randomUUID(), label: 'M' },
  ] }
  const values = size.values.map((value, index) => ({
    id: crypto.randomUUID(), label: '아동 · ' + value.label, priceDelta: 500 + index * 100,
    sortOrder: index, active: index === 0, variantValues: { [audience.id]: audience.values[0].id, [size.id]: value.id },
  }))
  const product = testProduct({ id: crypto.randomUUID(), optionGroups: [{
    id: crypto.randomUUID(), name: '판매 조합', sortOrder: 0, active: true,
    selectionType: 'single', required: true, minSelections: 1, maxSelections: 1,
    variantAxes: [audience, size], values,
  }] })
  const { container } = render(<ProductCatalogEditor saleId={crypto.randomUUID()} product={product} />)
  const batch = screen.getByText('아동', { selector: 'strong' }).closest('details')!
  fireEvent.click(batch.querySelector('summary')!)
  const copy = await within(batch).findByRole('button', { name: '이 조합 복사' })
  expect(screen.queryByText('선택 항목 편집')).not.toBeInTheDocument()
  fireEvent.click(copy)
  const bulk = within(screen.getByRole('heading', { name: '조합 일괄 추가' }).parentElement!)
  fireEvent.change(bulk.getByRole('combobox', { name: '대상' }), { target: { value: audience.values[1].id } })
  fireEvent.click(bulk.getByRole('button', { name: '2개 조합 추가' }))

  const saved = optionGroups(container)[0].values
  expect(saved.slice(0, 2)).toEqual(values)
  expect(saved.slice(2)).toMatchObject(values.map((value, index) => ({
    label: '성인 · ' + size.values[index].label, priceDelta: value.priceDelta, active: value.active,
    variantValues: { [audience.id]: audience.values[1].id, [size.id]: size.values[index].id },
  })))
  expect(new Set(saved.map((value) => value.id)).size).toBe(4)
})
