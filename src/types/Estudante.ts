export interface Estudante {
  nome: string;
  matricula: string;
  fotoUrl?: string;
  curso?: string;
  situacaoAtiva?: boolean;
  tipo?: 'aluno' | 'servidor';
}