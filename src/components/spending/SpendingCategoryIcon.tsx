/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Utensils,
  Bus,
  Printer,
  Home,
  Smartphone,
  ShoppingBag,
  HeartPulse,
  MoreHorizontal,
  Wallet,
  GraduationCap,
  Award,
  Briefcase,
  Gift,
  Coins,
  Banknote,
  CreditCard,
} from 'lucide-react';
import type { PaymentMethodId, SpendingCategoryId } from '../../types/spending';

interface CategoryIconProps {
  categoryId: SpendingCategoryId;
  size?: number;
  className?: string;
}

export function SpendingCategoryIcon({
  categoryId,
  size = 18,
  className = '',
}: CategoryIconProps) {
  switch (categoryId) {
    case 'food_tea':
      return <Utensils size={size} className={className} />;
    case 'transport':
      return <Bus size={size} className={className} />;
    case 'print_study':
      return <Printer size={size} className={className} />;
    case 'mess_bills':
      return <Home size={size} className={className} />;
    case 'mobile_net':
      return <Smartphone size={size} className={className} />;
    case 'hangout_shopping':
      return <ShoppingBag size={size} className={className} />;
    case 'health_medicine':
      return <HeartPulse size={size} className={className} />;
    case 'others_expense':
      return <MoreHorizontal size={size} className={className} />;
    case 'pocket_money':
      return <Wallet size={size} className={className} />;
    case 'tuition_income':
      return <GraduationCap size={size} className={className} />;
    case 'scholarship':
      return <Award size={size} className={className} />;
    case 'part_time':
      return <Briefcase size={size} className={className} />;
    case 'gift':
      return <Gift size={size} className={className} />;
    case 'others_income':
    default:
      return <Coins size={size} className={className} />;
  }
}

interface PaymentIconProps {
  method: PaymentMethodId;
  size?: number;
  className?: string;
}

export function PaymentMethodIcon({ method, size = 14, className = '' }: PaymentIconProps) {
  switch (method) {
    case 'cash':
      return <Banknote size={size} className={className} />;
    case 'bkash':
    case 'nagad':
    case 'rocket':
      return <Smartphone size={size} className={className} />;
    case 'bank_card':
      return <CreditCard size={size} className={className} />;
    case 'others':
    default:
      return <Wallet size={size} className={className} />;
  }
}
