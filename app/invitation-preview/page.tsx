import type { Metadata } from "next";
import InvitationPrototype from "@/components/invitation/InvitationPrototype";

/**
 * PROTOTYPE, Sprint 10.1. La sensation avant l'architecture.
 *
 * Accessible en production, par choix : la page ne sert que des données
 * fictives écrites en dur, ne fait aucun appel réseau, n'écrit nulle part et
 * n'est mesurée par rien. Quelqu'un qui tomberait sur l'adresse verrait une
 * carte de démonstration, et c'est tout.
 *
 * Aucun lien n'y mène. Ce n'est pas une protection, seulement une raison de
 * plus de ne rien y mettre de réel : la garde, ici, c'est le contenu.
 *
 * `noindex` en revanche est une vraie précaution : ne pas être lié n'empêche
 * pas d'être indexé le jour où l'adresse circule.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Star Invitation · prototype",
};

export default function InvitationPreviewPage() {
  return <InvitationPrototype />;
}
