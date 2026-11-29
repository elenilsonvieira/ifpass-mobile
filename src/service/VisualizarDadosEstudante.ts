import { Estudante } from '../types/Estudante';
import { api } from './AuthService';

export async function buscarDadosEstudante(): Promise<Estudante> {
  const { data } = await api.get<Estudante | { estudante: Estudante }>('/estudantes/me');
  return 'estudante' in data ? data.estudante : data;
}