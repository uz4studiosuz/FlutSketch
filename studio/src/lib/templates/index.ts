// Polished, fully working sample apps (built with the agent tools + FlutScript and checked by
// check_project). Shown first among the samples on the projects page.
import type { Project } from "../model";

import events from "./events.json";
import expenses from "./expenses.json";
import fitness from "./fitness.json";
import recipes from "./recipes.json";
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
    key: "fitness",
    title: "Fitnes",
    description: "Kunlik maqsad halqasi, suv hisobi, mashg'ulotlar katalogi, tarix grafigi va profil",
    icon: "fitness_center",
    project: fitness as unknown as Project,
    isNew: true,
  },
  {
    key: "recipes",
    title: "Retseptlar",
    description: "Qidiruv va kategoriyalar, retsept sahifasi, sevimlilar, belgilanadigan xarid ro'yxati",
    icon: "restaurant_menu",
    project: recipes as unknown as Project,
    isNew: true,
  },
  {
    key: "events",
    title: "Afisha",
    description: "Tadbirlar, chipta soni va narx, tasdiqlash, QR kodli chiptalar saqlanadi",
    icon: "confirmation_number",
    project: events as unknown as Project,
    isNew: true,
  },
  {
    key: "shop-pro",
    title: "Do'kon Pro",
    description: "CMS mahsulotlar, qidiruv + kategoriya, tafsilotlar, savat va jami, pastki menyu",
    icon: "storefront",
    project: shop as unknown as Project,
  },
  {
    key: "expenses",
    title: "Xarajatlar hisobi",
    description: "Byudjet halqasi, kategoriya grafigi, qo'shish/o'chirish, ma'lumotlar saqlanadi",
    icon: "account_balance_wallet",
    project: expenses as unknown as Project,
  },
];
