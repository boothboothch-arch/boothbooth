import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OrderForm } from './order-form'
import type { ProductConfig, ProductOptionGroup } from '../domain/order'

vi.mock('next/script', () => ({ default: () => null }))
afterEach(cleanup)

it('shows a separate birth date field only for products with birth date input enabled', () => {
  const product: ProductConfig = {
    id: crypto.randomUUID(), type: 'shirt', name: '생일티셔츠', description: '', unitPrice: 42000,
    stockLimit: null, remainingStock: null, optionGroups: [],
    customization: { initialEnabled: false, birthDateEnabled: true, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
  }
  const disabled: ProductConfig = { ...product, id: crypto.randomUUID(), name: '기본티셔츠', customization: { ...product.customization, birthDateEnabled: false } }
  render(<OrderForm products={[product, disabled]} serverNow={new Date().toISOString()}
    hardExpiresAt={new Date(Date.now() + 30 * 60_000).toISOString()}
    shippingFee={3000} freeShippingThreshold={80000} remoteAreaSurcharge={0} remotePostalRanges={[]} />)
  fireEvent.click(screen.getByRole('button', { name: '생일티셔츠 추가' }))
  fireEvent.click(screen.getByRole('button', { name: '기본티셔츠 추가' }))
  const first = screen.getByLabelText('1번 상품 생년월일')
  const second = screen.getByLabelText('2번 상품 생년월일')
  fireEvent.change(first, { target: { value: '2000-02-29' } })
  fireEvent.change(second, { target: { value: '2020-05-06' } })
  expect(first).toHaveValue('2000-02-29')
  expect(second).toHaveValue('2020-05-06')
  expect(screen.queryByLabelText('3번 상품 생년월일')).not.toBeInTheDocument()
  expect(document.querySelector('input[name="birthDate"]')).not.toBeInTheDocument()
})

it('shows option groups and values in catalog order even when stored sortOrder values disagree', () => {
  const size: ProductOptionGroup = {
    id: crypto.randomUUID(), name: '사이즈', selectionType: 'single',
    required: true, minSelections: 1, maxSelections: 1, sortOrder: 9, active: true,
    values: ['아동 S', '아동 M', '아동 L', '아동 XL'].map((label, index) => ({
      id: crypto.randomUUID(), label, priceDelta: 0, active: true,
      sortOrder: [3, 5, 6, 0][index],
    })),
  }
  const extras: ProductOptionGroup = {
    ...size, id: crypto.randomUUID(), name: '추가 옵션', selectionType: 'multiple',
    sortOrder: 0, maxSelections: 2,
    values: [
      { id: crypto.randomUUID(), label: '앞면', priceDelta: 0, active: true, sortOrder: 8 },
      { id: crypto.randomUUID(), label: '숨김', priceDelta: 0, active: false, sortOrder: 1 },
      { id: crypto.randomUUID(), label: '뒷면', priceDelta: 1000, active: true, sortOrder: 0 },
    ],
  }
  const product: ProductConfig = {
    id: crypto.randomUUID(), type: 'shirt', name: '테스트 상품', description: '', unitPrice: 30000,
    stockLimit: null, remainingStock: null, optionGroups: [size, extras],
    customization: { initialEnabled: false, birthDateEnabled: false, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
  }
  render(<OrderForm products={[product]} serverNow={new Date().toISOString()}
    hardExpiresAt={new Date(Date.now() + 30 * 60_000).toISOString()}
    shippingFee={3000} freeShippingThreshold={80000} remoteAreaSurcharge={0} remotePostalRanges={[]} />)

  const select = screen.getByRole('combobox', { name: '사이즈' })
  expect(within(select).getAllByRole('option').map(option => option.textContent)).toEqual([
    '선택해주세요', '아동 S', '아동 M', '아동 L', '아동 XL',
  ])
  expect(select).toHaveValue(size.values[0].id)
  const groups = screen.getAllByRole('group').filter(group => group.classList.contains('option-choice-field'))
  expect(groups.map(group => group.querySelector('legend')?.textContent)).toEqual(['사이즈*필수', '추가 옵션*필수'])
  const checkboxes = within(groups[1]).getAllByRole('checkbox')
  expect(checkboxes[0]).toHaveAccessibleName('앞면')
  expect(checkboxes[0]).toBeChecked()
  expect(checkboxes[1]).toHaveAccessibleName(/뒷면/)
  expect(checkboxes[1]).not.toBeChecked()
  expect(screen.queryByText('숨김')).not.toBeInTheDocument()
})

it('preselects a single available choice and requires an explicit selection when several remain', async () => {
  const children = { id: 'children', label: '아동' }
  const adults = { id: 'adults', label: '성인' }
  const short = { id: 'short', label: '반팔' }
  const long = { id: 'long', label: '긴팔' }
  const white = { id: 'white', label: '흰색' }
  const black = { id: 'black', label: '검정' }
  const kidSize = { id: '110', label: '110' }
  const stoppedSize = { id: '120', label: '120' }
  const adultSize = { id: 'm', label: 'M' }
  const smallSize = { id: 's', label: 'S' }
  const blackSize = { id: 'xl', label: 'XL' }
  const variant = (variantValues: Record<string, string>, priceDelta: number, active = true) => ({
    id: crypto.randomUUID(), label: '의류 조합', active, sortOrder: 0, priceDelta, variantValues,
  })
  const group: ProductOptionGroup = {
    id: crypto.randomUUID(), name: '의류 옵션', selectionType: 'single', required: true, minSelections: 1, maxSelections: 1, sortOrder: 0, active: true,
    variantAxes: [
      { id: 'audience', name: '구분', values: [children, adults] },
      { id: 'style', name: '의류 종류', values: [short, long] },
      { id: 'color', name: '색상', values: [white, black] },
      { id: 'size', name: '사이즈', values: [kidSize, stoppedSize, adultSize, smallSize, blackSize] },
    ],
    values: [
      variant({ audience: children.id, style: short.id, color: white.id, size: kidSize.id }, 1000),
      variant({ audience: children.id, style: short.id, color: white.id, size: stoppedSize.id }, 5000, false),
      variant({ audience: adults.id, style: short.id, color: white.id, size: adultSize.id }, 2000),
      variant({ audience: adults.id, style: short.id, color: white.id, size: smallSize.id }, 0),
      variant({ audience: adults.id, style: short.id, color: black.id, size: blackSize.id }, 3000),
      variant({ audience: children.id, style: long.id, color: white.id, size: kidSize.id }, 0, false),
    ],
  }
  const product: ProductConfig = {
    id: crypto.randomUUID(), type: 'shirt', name: '이니셜 티셔츠', description: '', unitPrice: 30000,
    stockLimit: null, remainingStock: null, optionGroups: [group],
    customization: { initialEnabled: false, birthDateEnabled: false, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
  }
  const stopped: ProductConfig = {
    ...product, id: crypto.randomUUID(), name: '판매 중단 티셔츠',
    optionGroups: [{ ...group, values: group.values.map((option) => ({ ...option, active: false })) }],
  }
  const single: ProductConfig = {
    ...product, id: crypto.randomUUID(), name: '단일 옵션 티셔츠',
    optionGroups: [{ ...group, values: [group.values[0]] }],
  }
  render(<OrderForm products={[stopped, product, single]} serverNow={new Date().toISOString()}
    hardExpiresAt={new Date(Date.now() + 30 * 60_000).toISOString()}
    shippingFee={3000} freeShippingThreshold={80000} remoteAreaSurcharge={0} remotePostalRanges={[]} />)

  const picker = within(screen.getByRole('group', { name: '의류 옵션' }))
  expect(screen.getByRole('button', { name: '판매 중단 티셔츠 추가' })).toBeDisabled()
  expect(picker.getByRole('radio', { name: '아동' })).not.toBeChecked()
  expect(picker.queryByRole('group', { name: '사이즈' })).not.toBeInTheDocument()

  fireEvent.click(picker.getByRole('radio', { name: '아동' }))
  expect(picker.getByRole('radio', { name: '반팔' })).toBeChecked()
  expect(picker.getByRole('radio', { name: '흰색' })).toBeChecked()
  expect(picker.queryByRole('radio', { name: /^M/ })).not.toBeInTheDocument()

  expect(picker.getByRole('radio', { name: /^110/ })).toBeChecked()
  const soldOut = picker.getByRole('radio', { name: '120 (품절)' })
  expect(soldOut).toBeDisabled()
  expect(soldOut).not.toBeChecked()
  expect(screen.getByRole('button', { name: '34,000원 주문하기' })).toBeInTheDocument()

  fireEvent.click(picker.getByRole('radio', { name: '긴팔' }))
  expect(picker.getByRole('radio', { name: '110 (품절)' })).toBeDisabled()
  expect(screen.getByRole('button', { name: '주문하기' })).toBeInTheDocument()

  fireEvent.click(picker.getByRole('radio', { name: '성인' }))
  expect(picker.queryByRole('radio', { name: /^110/ })).not.toBeInTheDocument()
  expect(picker.queryByRole('group', { name: '사이즈' })).not.toBeInTheDocument()
  fireEvent.click(picker.getByRole('radio', { name: '흰색' }))
  expect(picker.getByRole('radio', { name: /^M/ })).not.toBeChecked()
  const submit = screen.getByRole('button', { name: '주문하기' })
  fireEvent.submit(submit.closest('form')!)
  expect(await picker.findByText('선택을 완료해주세요.')).toBeInTheDocument()

  fireEvent.click(picker.getByRole('radio', { name: /^M/ }))
  expect(picker.queryByText('선택을 완료해주세요.')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: '35,000원 주문하기' })).toBeInTheDocument()

  fireEvent.click(picker.getByRole('radio', { name: '검정' }))
  expect(picker.queryByRole('radio', { name: /^M/ })).not.toBeInTheDocument()
  expect(picker.getByRole('radio', { name: /^XL/ })).toBeChecked()
  expect(screen.getByRole('button', { name: '36,000원 주문하기' })).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: '단일 옵션 티셔츠 추가' }))
  const singleCard = screen.getByText('단일 옵션 티셔츠', { selector: 'article strong' }).closest('article')!
  expect(within(singleCard).getByRole('radio', { name: /^110/ })).toBeChecked()
  expect(screen.getByRole('button', { name: '67,000원 주문하기' })).toBeInTheDocument()
})

it('renders optional independent options as buttons and preserves the ability to skip them', () => {
  const group: ProductOptionGroup = {
    id: crypto.randomUUID(), name: '의류 종류', selectionType: 'single', required: false,
    minSelections: 0, maxSelections: 1, sortOrder: 0, active: true, displayAsButtons: true,
    values: [
      { id: crypto.randomUUID(), label: '반팔', priceDelta: 0, active: true, sortOrder: 0 },
      { id: crypto.randomUUID(), label: '긴팔', priceDelta: 5000, active: true, sortOrder: 1 },
    ],
  }
  const product: ProductConfig = {
    id: crypto.randomUUID(), type: 'shirt', name: '성인 티셔츠', description: '', unitPrice: 30000,
    stockLimit: null, remainingStock: null, optionGroups: [group],
    customization: { initialEnabled: false, birthDateEnabled: false, stickerEnabled: false, referenceImagesEnabled: false, extraRequestEnabled: false },
  }
  render(<OrderForm products={[product]} serverNow={new Date().toISOString()}
    hardExpiresAt={new Date(Date.now() + 30 * 60_000).toISOString()}
    shippingFee={3000} freeShippingThreshold={80000} remoteAreaSurcharge={0} remotePostalRanges={[]} />)

  const buttons = within(screen.getByRole('group', { name: '의류 종류' }))
  expect(buttons.getByRole('radio', { name: '선택 안 함' })).toBeChecked()
  fireEvent.click(buttons.getByRole('radio', { name: /^긴팔/ }))
  expect(screen.getByRole('button', { name: '38,000원 주문하기' })).toBeInTheDocument()
  fireEvent.click(buttons.getByRole('radio', { name: '선택 안 함' }))
  expect(screen.getByRole('button', { name: '33,000원 주문하기' })).toBeInTheDocument()
})
