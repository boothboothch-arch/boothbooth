'use client'

import { useState } from 'react'
import type { ProductOptionGroup } from '@/features/order/domain/order'
import { getSingleVariantOptionId, ProductVariantPicker } from '@/features/order/ui/product-variant-picker'

export function SaleVariantPreview({ productName, unitPrice, group }: {
  productName: string
  unitPrice: number
  group: ProductOptionGroup
}) {
  const [selectedId, setSelectedId] = useState(() => getSingleVariantOptionId(group))
  const option = group.values.find((value) => value.id === selectedId && value.active)

  return (
    <div className="sale-variant-preview__product">
      <h3>{productName}</h3>
      <ProductVariantPicker group={group} selectedOptionId={selectedId} onSelect={setSelectedId} autoSelectSingle />
      <div className="sale-variant-preview__amount">
        <span>상품 금액</span>
        <strong>{(unitPrice + (option?.priceDelta ?? 0)).toLocaleString('ko-KR')}원</strong>
      </div>
    </div>
  )
}
