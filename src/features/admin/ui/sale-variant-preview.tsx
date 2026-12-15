'use client'

import { useState } from 'react'
import { isVariantOptionGroup, type ProductOptionGroup } from '@/features/order/domain/order'
import { getSingleVariantOptionId, ProductVariantPicker, SingleOptionButtons } from '@/features/order/ui/product-variant-picker'

export function SaleVariantPreview({ productName, unitPrice, groups }: {
  productName: string
  unitPrice: number
  groups: ProductOptionGroup[]
}) {
  const [selected, setSelected] = useState<Record<string, string | undefined>>(() => Object.fromEntries(
    groups.map((group) => [
      group.id,
      isVariantOptionGroup(group) ? getSingleVariantOptionId(group)
        : group.required || group.minSelections > 0 ? group.values.find((value) => value.active)?.id : undefined,
    ]),
  ))
  const total = groups.reduce((amount, group) =>
    amount + (group.values.find((value) => value.id === selected[group.id] && value.active)?.priceDelta ?? 0), unitPrice)

  return (
    <div className="sale-variant-preview__product">
      <h3>{productName}</h3>
      {groups.map((group) => {
        const select = (id?: string) => setSelected((current) => ({ ...current, [group.id]: id }))
        return isVariantOptionGroup(group)
          ? <ProductVariantPicker key={group.id} group={group} selectedOptionId={selected[group.id]} onSelect={select} autoSelectSingle />
          : <SingleOptionButtons key={group.id} group={group} selectedId={selected[group.id]} onSelect={select} />
      })}
      <div className="sale-variant-preview__amount">
        <span>상품 금액</span>
        <strong>{total.toLocaleString('ko-KR')}원</strong>
      </div>
    </div>
  )
}
