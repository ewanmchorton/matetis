import { firstLoad } from "@/shared/lib/first-load";
import { ProgramPage, ProgramSeed } from "@/views/program";
import { initialProgram } from "@/views/program/server";

export default async function Program() {
  return (
    <ProgramSeed value={(await firstLoad()) ? await initialProgram() : null}>
      <ProgramPage />
    </ProgramSeed>
  );
}
