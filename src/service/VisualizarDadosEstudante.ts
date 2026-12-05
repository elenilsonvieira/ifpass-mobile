import { Estudante } from '../types/Estudante';
import type { AuthenticatedUser } from './AuthService';

export function buscarDadosEstudante(usuario: AuthenticatedUser | null): Estudante {
  if (!usuario) {
    throw new Error('Não há um usuário autenticado na sessão atual.');
  }

  return {
    matricula: usuario.matricula,
    nome: usuario.nome,
    tipo: usuario.tipo,
  };
}
