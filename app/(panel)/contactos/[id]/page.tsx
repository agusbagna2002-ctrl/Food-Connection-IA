import { redirect } from "next/navigation";

export default async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/contactos?cliente=${encodeURIComponent((await params).id)}`);
}
