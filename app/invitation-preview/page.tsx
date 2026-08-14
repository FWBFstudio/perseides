import { notFound } from "next/navigation";
import { debugSurfacesEnabled } from "@/lib/debug";
import InvitationPrototype from "@/components/invitation/InvitationPrototype";

/**
 * PROTOTYPE, Sprint 10.1. Juger la sensation avant de financer le reste.
 *
 * Cette page n'existe pas en production : elle sert à éprouver le mouvement
 * avec des données contrôlées, sans stockage, sans URL publique, sans partage
 * et sans mesure. Rien du parcours réel n'est touché.
 */
export const dynamic = "force-dynamic";

export default function InvitationPreviewPage() {
  if (!debugSurfacesEnabled()) notFound();
  return <InvitationPrototype />;
}
