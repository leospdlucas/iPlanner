import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { VERSAO, analisarVersao, compararVersoes, versaoEhMaior } from "./versao";

describe("analisarVersao", () => {
  it("lê os três campos", () => {
    expect(analisarVersao("2.13.4")).toEqual([2, 13, 4]);
  });

  it("ignora espaços e sufixos de pré-lançamento", () => {
    expect(analisarVersao("  1.2.3 ")).toEqual([1, 2, 3]);
    expect(analisarVersao("1.2.3-beta.1")).toEqual([1, 2, 3]);
  });

  it("recusa o que não é semver", () => {
    expect(analisarVersao("1.2")).toBeNull();
    expect(analisarVersao("v1.2.3")).toBeNull();
    expect(analisarVersao("")).toBeNull();
    expect(analisarVersao("<!doctype html>")).toBeNull();
  });
});

describe("compararVersoes", () => {
  it("compara número a número, não texto a texto", () => {
    expect(compararVersoes("1.0.10", "1.0.9")).toBe(1);
    expect(compararVersoes("1.0.9", "1.0.10")).toBe(-1);
    expect(compararVersoes("1.10.0", "1.9.99")).toBe(1);
    expect(compararVersoes("10.0.0", "9.99.99")).toBe(1);
  });

  it("dá zero para versões iguais", () => {
    expect(compararVersoes("1.4.2", "1.4.2")).toBe(0);
  });

  it("respeita a precedência maior > menor > correção", () => {
    expect(compararVersoes("2.0.0", "1.99.99")).toBe(1);
    expect(compararVersoes("1.3.0", "1.2.99")).toBe(1);
    expect(compararVersoes("1.2.1", "1.2.0")).toBe(1);
  });

  // Uma resposta inválida (página de erro da CDN, HTML de login) não pode
  // parecer "mais nova", senão o app recarrega em laço.
  it("trata versão inválida como igual", () => {
    expect(compararVersoes("banana", "1.0.0")).toBe(0);
    expect(compararVersoes("1.0.0", "")).toBe(0);
    expect(compararVersoes("9.9.9", "não é versão")).toBe(0);
  });
});

describe("versaoEhMaior", () => {
  it("só é verdadeiro quando a candidata está à frente", () => {
    expect(versaoEhMaior("1.0.1", "1.0.0")).toBe(true);
    expect(versaoEhMaior("1.0.0", "1.0.0")).toBe(false);
    expect(versaoEhMaior("0.9.9", "1.0.0")).toBe(false);
  });

  it("não dispara com resposta inválida", () => {
    expect(versaoEhMaior("", "1.0.0")).toBe(false);
    expect(versaoEhMaior("<html>", "1.0.0")).toBe(false);
  });
});

describe("VERSAO", () => {
  it("é semver", () => {
    expect(analisarVersao(VERSAO)).not.toBeNull();
  });

  // As duas versões precisam andar juntas: o package.json é o que o Vercel
  // mostra, o VERSAO é o que o navegador compara.
  it("está igual à do package.json", () => {
    const caminho = fileURLToPath(new URL("../../package.json", import.meta.url));
    const pacote = JSON.parse(readFileSync(caminho, "utf8")) as { version?: string };
    expect(pacote.version).toBe(VERSAO);
  });
});
