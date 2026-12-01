/**
 * Lo que trae un formulario recién creado, según su tipo. Puro.
 */
import { defaultDefinition, type FormDefinition, type FormType } from "./fields";
import type { SurveyCategory } from "./survey-categories";
import { eodTemplate } from "@/lib/eod/templates";
import type { EodVariant } from "@/lib/eod/types";
import type { FormLayout, WelcomeScreen } from "./presentation";

export interface FormDesign {
  title: string;
  intro: string;
  submitLabel: string;
  showLogo: boolean;
  /** 00541: todo en una página (`list`, el de siempre) o una pregunta por pantalla (`steps`). */
  layout?: FormLayout;
  /** 00541: la pantalla de inicio de «Una pregunta por pantalla». */
  welcome?: WelcomeScreen;
}

export interface SurveyConfig {
  scoreFieldKey: string;
  category: SurveyCategory;
  oncePerContact: boolean;
}

export interface ContractConfig {
  title: string;
  signatureRequired: boolean;
  acceptLabel: string;
  ccEmails: string[];
  /** Mandarle también la copia firmada al Owner del negocio (por defecto, sí). */
  copyToOwner: boolean;
  /**
   * `terms` (Aceptación de términos, el de siempre): texto → preguntas → casilla y firma, igual para todos.
   * `contract` (Contrato): primero las preguntas, después el texto con esos datos (variables) y las firmas.
   */
  mode: ContractMode;
  /** "Firma de ambas partes" (solo en modo Contrato): la firma del negocio que se estampa abajo del texto. */
  businessSigner: BusinessSigner;
  /**
   * El correo que recibe quien firma, con su copia en PDF. Sin esto (o `null`), el texto de siempre
   * («Tu copia firmada: …»). Con esto, el asunto y el texto de este contrato (ver `lib/forms/contract/copy-email.ts`).
   */
  copyEmail?: ContractCopyEmail | null;
}

/** El correo personalizado de la copia firmada: asunto y texto (HTML del editor de correos o texto), con variables. */
export interface ContractCopyEmail {
  subject: string;
  body: string;
}

export type ContractMode = "terms" | "contract";

export interface BusinessSigner {
  enabled: boolean;
  name: string;
  role: string;
  /** La imagen en el bucket privado `contracts` (`<workspace>/<form>/business-signer/<id>.png|jpg`). */
  signaturePath: string | null;
}

export const NO_BUSINESS_SIGNER: BusinessSigner = { enabled: false, name: "", role: "", signaturePath: null };

export const DEFAULT_ACCEPT_LABEL = "Leí y acepto el contrato";

export function defaultDesign(name: string): FormDesign {
  return { title: name, intro: "", submitLabel: "", showLogo: true };
}

export function defaultSurveyConfig(): SurveyConfig {
  return { scoreFieldKey: "nps", category: "servicio", oncePerContact: false };
}

export function defaultContractConfig(name: string): ContractConfig {
  return { title: name, signatureRequired: true, acceptLabel: DEFAULT_ACCEPT_LABEL, ccEmails: [], copyToOwner: true, mode: "terms", businessSigner: NO_BUSINESS_SIGNER };
}

export interface NewFormParts {
  definition: FormDefinition;
  design: FormDesign;
  surveyConfig: SurveyConfig | null;
  contractConfig: ContractConfig | null;
}

/** `variant` solo cuenta para un EOD: decide si nace con la plantilla de setters (con canales) o la general. */
export function newFormParts(type: FormType, name: string, variant: EodVariant = "general"): NewFormParts {
  return {
    definition: type === "eod" ? eodTemplate(variant) : defaultDefinition(type),
    design: defaultDesign(name),
    surveyConfig: type === "survey" ? defaultSurveyConfig() : null,
    contractConfig: type === "contract" ? defaultContractConfig(name) : null,
  };
}
