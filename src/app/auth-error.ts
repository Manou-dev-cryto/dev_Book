export function getAuthErrorMessage(error?: string) {
  switch (error) {
    case 'OAuthAccountNotLinked':
      return 'Cette adresse est déjà utilisée avec une autre méthode de connexion. Connecte-toi d’abord avec celle-ci.';
    case 'AccessDenied':
      return 'La connexion Google a été annulée.';
    case 'Configuration':
    case 'OAuthCallbackError':
      return 'La connexion Google est momentanément indisponible. Réessaie plus tard.';
    default:
      return error
        ? 'La connexion a échoué. Vérifie la configuration OAuth.'
        : undefined;
  }
}
