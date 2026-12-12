import { FaArrowRight, FaBookOpen, FaInfinity, FaRegClock } from "react-icons/fa6";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import IMG_COALA_NOVIDADE from "../../img/mascote-fotos/cara-apaixonado.webp";
import IMG_COALA_RECOMENDADO from "../../img/mascote-fotos/coala_recomendado.webp";

export function Planos() {
  return (
    <div className="flex flex-col items-center bg-[#FAFAFA] text-center px-6 pt-16 md:pt-20">
      <span className="inline-block rounded-full bg-white px-5 py-2 text-xs font-bold text-[#b5172b] border border-[#f4b8c1] shadow-[0_3px_0_#f4b8c1]">
        Nossos Planos
      </span>
      <h2 className="mt-5 text-3xl md:text-5xl font-medium leading-tight text-[#2b2328]">
        Um <span className="text-[#b5172b]">único pagamento</span>, nenhum custo recorrente.
      </h2>
      <p className="mt-4 max-w-xl text-[#3a3036]">
        Escolha o plano ideal para você criar sua página personalizada. Você
        pode escolher entre os planos abaixo.
      </p>
      <PlanoPageContent />
    </div>
  );
}

function PlanoPageContent() {
  const planos = [
    {
      rotulo: "Retrospectiva",
      titulo: "Por 24 Horas",
      icone: <FaRegClock className="w-6 h-6" />,
      descricao: "Ideal para uma surpreender em um momento único.",
      recomendado: false,
      precoAntigo: "R$ 19,90",
      precoAtual: "R$ 14,90",
      periodo: "uma vez",
      recursos: [
        { rotulo: "Disponível", valor: "Por 24 horas" },
        { rotulo: "Editável", valor: "Por 24 horas" },
      ],
    },
    {
      rotulo: "Retrospectiva",
      titulo: "Para Sempre",
      icone: <FaInfinity className="w-6 h-6" />,
      descricao: "Para acompanhar o crescimento de novas memórias.",
      recomendado: true,
      precoAntigo: "R$ 24,90",
      precoAtual: "R$ 19,90",
      periodo: "uma vez",
      recursos: [
        { rotulo: "Disponível", valor: "Eternamente" },
        { rotulo: "Editável", valor: "Eternamente" },
      ],
    },
  ];

  return (
    <div className="w-full flex justify-center pt-20 pb-16 md:pt-36 md:pb-24">
      <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-14 md:gap-12">
        {planos.map((plano, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: index * 0.12 }}
            className={`relative ${plano.recomendado ? "mt-20 md:mt-0" : ""}`}
          >
            {/* Coala apoiado na borda de cima do card (só no plano recomendado) */}
            {plano.recomendado && IMG_COALA_RECOMENDADO && (
              <div className="pointer-events-none absolute bottom-full left-6 z-10 translate-y-6 rotate-4 md:left-8 md:translate-y-8">
                <img
                  src={IMG_COALA_RECOMENDADO}
                  alt="Coala mascote do HeartCode"
                  width={320}
                  height={320}
                  className="block w-28 sm:w-32 md:w-36 drop-shadow-lg"
                />
              </div>
            )}

            <div
              className={`group h-full p-6 md:p-8 rounded-3xl border-2 border-[#f4b8c1] bg-white flex flex-col gap-4 text-left transition-all duration-300 hover:-translate-y-1 ${
                plano.recomendado
                  ? "shadow-[7px_7px_0_#f0a3b1] hover:shadow-[10px_10px_0_#f0a3b1]"
                  : "shadow-[7px_7px_0_#f4c4cc] hover:shadow-[10px_10px_0_#f4c4cc]"
              }`}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 shrink-0 rounded-xl bg-[#e9b8bf] text-white flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                  {plano.icone}
                </div>
                <div className="flex flex-col items-start gap-1">
                  <span className="text-sm text-[#5a4f55] leading-none">
                    {plano.rotulo}
                  </span>
                  <h3 className="text-2xl font-bold text-[#8b1022] leading-none">
                    {plano.titulo}
                  </h3>
                </div>
              </div>

              <p className="text-[#5a4f55] text-sm">{plano.descricao}</p>

              <div className="flex flex-col gap-1 text-sm text-[#2b2328]">
                {plano.recursos.map((item) => (
                  <div key={item.rotulo} className="flex items-baseline gap-2">
                    <span>{item.rotulo}</span>
                    <span className="flex-1 border-b border-dotted border-[#cfa5ad]" />
                    <span className="font-bold">{item.valor}</span>
                  </div>
                ))}
              </div>

              <div className="pt-4">
                <span className="text-xs text-gray-400 line-through">
                  {plano.precoAntigo}
                </span>
                <p className="text-4xl font-bold text-[#2b2328]">
                  {plano.precoAtual}
                  <span className="text-gray-400 text-base font-semibold">
                    /{plano.periodo}
                  </span>
                </p>
              </div>

              <Link
                to="/criar"
                className={`mt-auto inline-flex items-center justify-center gap-2 rounded-xl py-3 font-bold transition-all duration-200 hover:translate-y-[1px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b5172b] ${
                  plano.recomendado
                    ? "bg-[#b5172b] text-white shadow-[0_4px_0_#7a0c1c] hover:bg-[#9f1239] hover:shadow-[0_3px_0_#7a0c1c]"
                    : "border-2 border-[#f4b8c1] bg-white text-[#8b1022] shadow-[0_4px_0_#f0a3b1] hover:bg-[#fff5f7] hover:shadow-[0_3px_0_#f0a3b1]"
                }`}
              >
                Criar minha página
                <FaArrowRight className="transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </div>
          </motion.div>
        ))}

        {/* Novidade: Scrapbook (ocupa a largura toda, abaixo dos dois planos) */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.24 }}
          className="relative md:col-span-2 mt-6 md:mt-4"
        >
          <div className="group relative p-6 pt-12 md:p-8 rounded-3xl border-2 border-[#f4b8c1] bg-white shadow-[7px_7px_0_#f4c4cc] transition-all duration-300 hover:-translate-y-1 hover:shadow-[10px_10px_0_#f4c4cc]">
            {/* Fita dourada "Novidade" (só no mobile, da borda esquerda para o topo) */}
            <div className="pointer-events-none absolute left-0 top-0 h-24 w-24 overflow-hidden rounded-tl-[22px] md:hidden">
              <span className="absolute -left-6 top-4 w-[100px] -rotate-45 bg-gradient-to-r from-[#d4a437] via-[#f7e08a] to-[#d4a437] py-[5px] text-center text-[10px] font-extrabold uppercase leading-none tracking-wide text-[#7a4a00] shadow-[0_2px_4px_rgba(122,74,0,0.35)]">
                Novidade
              </span>
            </div>

            {/* Espaço reservado para o coala da novidade (só no desktop) */}
            {IMG_COALA_NOVIDADE && (
              <img
                src={IMG_COALA_NOVIDADE}
                alt="Coala segurando a bandeira Novidade"
                className="pointer-events-none z-10 hidden drop-shadow-lg motion-safe:animate-float md:absolute md:bottom-2 md:left-12 md:block md:w-56"
                style={{ animationDuration: "5s" }}
              />
            )}

            <div
              className={`flex flex-col gap-4 text-left md:w-1/2 ${
                IMG_COALA_NOVIDADE ? "md:ml-auto" : "md:mx-auto"
              }`}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 shrink-0 rounded-xl bg-[#e9b8bf] text-white flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                  <FaBookOpen className="w-6 h-6" />
                </div>
                <div className="flex flex-col items-start gap-1">
                  <span className="text-sm text-[#5a4f55] leading-none">
                    Scrapbook
                  </span>
                  <h3 className="text-2xl font-bold text-[#8b1022] leading-none">
                    Para Sempre
                  </h3>
                </div>
              </div>

              <p className="text-[#5a4f55] text-sm">
                Um álbum completo para guardar seus melhores momentos.
              </p>

              <div className="flex flex-col gap-1 text-sm text-[#2b2328]">
                {[
                  { rotulo: "Disponível", valor: "Eternamente" },
                  { rotulo: "Editável", valor: "Eternamente" },
                ].map((item) => (
                  <div key={item.rotulo} className="flex items-baseline gap-2">
                    <span>{item.rotulo}</span>
                    <span className="flex-1 border-b border-dotted border-[#cfa5ad]" />
                    <span className="font-bold">{item.valor}</span>
                  </div>
                ))}
              </div>

              <div className="pt-4">
                <span className="text-xs text-gray-400 line-through">
                  R$ 39,90
                </span>
                <p className="text-4xl font-bold text-[#2b2328]">
                  R$ 29,90
                  <span className="text-gray-400 text-base font-semibold">
                    /uma vez
                  </span>
                </p>
              </div>

              <Link
                to="/criar"
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#f4b8c1] bg-white py-3 font-bold text-[#8b1022] shadow-[0_4px_0_#f0a3b1] transition-all duration-200 hover:translate-y-[1px] hover:bg-[#fff5f7] hover:shadow-[0_3px_0_#f0a3b1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b5172b]"
              >
                Crie o seu agora
                <FaArrowRight className="transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}