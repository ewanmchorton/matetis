import { ProgramPage, ProgramSeed } from "@/views/program";
import { initialProgram } from "@/views/program/server";

export default async function Program() {
  return (
    <ProgramSeed value={await initialProgram()}>
      <ProgramPage />
    </ProgramSeed>
  );
}
