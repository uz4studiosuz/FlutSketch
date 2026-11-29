// Polished, fully working sample apps (built with the agent tools + FlutScript and checked by
// check_project). Shown first among the samples on the projects page.
import type { Project } from "../model";

import expenses from "./expenses.json";
import shop from "./shop.json";

export interface Template {
  key: string;
  title: string;
  description: string;
  icon: string;
  project: Project;
  isNew?: boolean;
}

export const TEMPLATES: Template[] = [
  {
    key: "shop-pro",
    title: "Do'kon Pro",
    description: "CMS mahsulotlar, qidiruv + kategoriya, tafsilotlar, savat va jami, pastki menyu",
    icon: "storefront",
    project: shop as unknown as Project,
    isNew: true,
  },
  {
    key: "expenses",
    title: "Xarajatlar hisobi",
    description: "Byudjet halqasi, kategoriya grafigi, qo'shish/o'chirish, ma'lumotlar saqlanadi",
    icon: "account_balance_wallet",
    project: expenses as unknown as Project,
    isNew: true,
  },
];
