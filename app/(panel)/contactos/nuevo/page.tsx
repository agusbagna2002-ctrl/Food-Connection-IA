import { redirect } from "next/navigation";

export default function Nuevo() {
  redirect("/contactos?nuevo=cliente");
}
