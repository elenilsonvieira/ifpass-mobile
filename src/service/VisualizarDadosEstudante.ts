import { Estudante } from '../types/Estudante';
<<<<<<< HEAD
import { api } from './AuthService';

export async function buscarDadosEstudante(): Promise<Estudante> {
  const { data } = await api.get<Estudante | { estudante: Estudante }>('/estudantes/me');
  return 'estudante' in data ? data.estudante : data;
}
=======

export async function buscarDadosEstudante(matriculaCustom?: string): Promise<Estudante> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        nome: 'Elenilson Vieira',
        fotoUrl: '',
        curso: 'Sistemas para Internet',
        matricula: matriculaCustom?.trim() || '20241014040029',
        situacaoAtiva: true,
      });
    }, 300);
  });
}
>>>>>>> upstream/main
