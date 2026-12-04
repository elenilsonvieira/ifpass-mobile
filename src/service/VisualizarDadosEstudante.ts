import { Estudante } from '../types/Estudante';
import { getStoredUser } from './AuthService';

export async function buscarDadosEstudante(): Promise<Estudante> {
  const usuario = await getStoredUser();
  if (!usuario) {
    throw new Error('Não há um usuário autenticado salvo no dispositivo.');
  }

  return {
    matricula: usuario.matricula,
    nome: usuario.nome,
    tipo: usuario.tipo,
  };
}
