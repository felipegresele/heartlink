import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./index.css";

import { Header } from "./components/header";
import { Footer } from "./components/footer/route";

import BoasVindas from "./components/boasvindas";
import Recursos from "./components/recursos";
import Faqs from "./components/faqs";
import Planos from "./components/planos";
import { EscolhaTema } from "./components/escolha$tema/route";
import RegrasComoFunciona from "./components/instrucoes";
import TermosDeUso from "./components/regras";
import { Privacidade } from "./components/regras/route";
import EscolherTemplate from "./components/criar-declaracao";
import LovePage from "./components/criar-declaracao/components/tela-presente/LovePage";
import { CriadorDeclaracao } from "./components/criar-declaracao/components/templates/padrao/template-basico";
import { TemplateNetflix } from "./components/criar-declaracao/components/templates/template-netflix";
import { MeusTemplates } from "./components/editar-templates-criados/meus-templates";
import { Sobre } from "./components/sobre";
import { FaqCompleto } from "./components/faqs/faq-completo";
import { DemoBanner } from "./components/criar-declaracao/components/demo-banner/demo-banner";
import { RecursosCardContainer } from "./components/resumo-container/resumo-container";
import { CriadorDeclaracaoDiaDasMaes } from "./components/criar-declaracao/components/templates/padrao/template-basico-mae";
import HeartCodeTrustBar from "./components/criar-declaracao/components/ui/trust-bar";
import Testimonials from "./components/avaliacoes/carrosel-avaliacoes";
import { PageMeta } from "./components/seo/page-meta";

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="conteudo">{children}</main>
      <Footer />
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/p/:slug" element={<LovePage />} />

        {/* Páginas normais */}
        <Route
          path="/"
          element={
            <Layout>
              <>
                <BoasVindas />
                <RegrasComoFunciona />
                <EscolhaTema />
                <HeartCodeTrustBar />
                <Testimonials />
                <RecursosCardContainer />
                <div className="flex justify-center px-4 md:px-8 py-4 bg-[#FAFAFA]">
                  <DemoBanner
                    onAbrirDemo={() =>
                      window.open(
                        "https://www.heartcodegift.com.br/p/37ca69",
                        "_blank",
                      )
                    }
                  />
                </div>
                <Planos />
                <Faqs />
              </>
            </Layout>
          }
        />

        <Route
          path="/perfil"
          element={
            <Layout>
              <PageMeta
                title="Meu perfil | HeartCode"
                description="Veja, edite e compartilhe os presentes digitais que você criou no HeartCode."
              />
              <MeusTemplates />
            </Layout>
          }
        />

        <Route
          path="/termos-de-uso"
          element={
            <Layout>
              <PageMeta
                title="Termos de uso | HeartCode"
                description="Leia os termos de uso do HeartCode, a plataforma de presentes digitais personalizados."
              />
              <TermosDeUso />
            </Layout>
          }
        />

        <Route
          path="/privacidade"
          element={
            <Layout>
              <PageMeta
                title="Política de privacidade | HeartCode"
                description="Saiba como o HeartCode coleta, usa e protege os seus dados e as fotos do seu presente digital."
              />
              <Privacidade />
            </Layout>
          }
        />

        <Route
          path="/criar"
          element={
            <Layout>
              <PageMeta
                title="Crie seu presente digital personalizado | HeartCode"
                description="Escolha um modelo e crie em minutos uma página-presente com fotos, música, retrospectiva animada e QR Code."
              />
              <EscolherTemplate />
            </Layout>
          }
        />

        <Route
          path="/padrao"
          element={
            <Layout>
              <PageMeta
                title="Criar presente digital: modelo padrão | HeartCode"
                description="Monte sua página-presente com fotos, mensagem, música e contador do tempo juntos."
              />
              <CriadorDeclaracao />
            </Layout>
          }
        />

        <Route
          path="/padrao-mae"
          element={
            <Layout>
              <PageMeta
                title="Presente digital para o Dia das Mães | HeartCode"
                description="Crie uma homenagem digital para a sua mãe, com fotos, mensagem especial, música e QR Code."
              />
              <CriadorDeclaracaoDiaDasMaes />
            </Layout>
          }
        />

        <Route
          path="/spotify"
          element={
            <Layout>
              <PageMeta
                title="Criar presente digital: modelo Spotify | HeartCode"
                description="Crie uma página-presente no estilo player de música, com a trilha sonora de vocês, fotos e QR Code."
              />
              <CriadorDeclaracao templatePadrao="SPOTIFY" />
            </Layout>
          }
        />

        <Route
          path="/netflix"
          element={
            <Layout>
              <PageMeta
                title="Criar presente digital: modelo Netflix | HeartCode"
                description="Crie uma página-presente no estilo streaming, com as fotos e os momentos de vocês."
              />
              <TemplateNetflix />
            </Layout>
          }
        />

        <Route
          path="/sobre"
          element={
            <Layout>
              <PageMeta
                title="Sobre a HeartCode | Presentes digitais personalizados"
                description="Conheça a HeartCode: a plataforma para criar páginas-presente com fotos, música e QR Code para quem você ama."
              />
              <Sobre />
            </Layout>
          }
        />

        <Route
          path="/help"
          element={
            <Layout>
              <PageMeta
                title="Perguntas frequentes | HeartCode"
                description="Tire suas dúvidas sobre o HeartCode: como criar o presente, pagamento, planos, edição e QR Code."
              />
              <FaqCompleto />
            </Layout>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;