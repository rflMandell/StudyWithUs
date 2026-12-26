import React, { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExternalLink, FileText, X } from 'lucide-react-native';

import { Button, Card, Text } from '@/components/ui';
import { useTheme } from '@/theme';

export type LegalPolicyTab = 'terms' | 'privacy' | 'cookies' | 'lgpd';

export interface LegalPoliciesModalProps {
  visible: boolean;
  onClose: () => void;
  initialTab?: LegalPolicyTab;
}

const POLICY_TABS: Array<{ id: LegalPolicyTab; label: string }> = [
  { id: 'terms', label: 'Termos' },
  { id: 'privacy', label: 'Privacidade' },
  { id: 'cookies', label: 'Cookies' },
  { id: 'lgpd', label: 'LGPD' },
];

const POLICY_EXTERNAL_URLS: Record<LegalPolicyTab, { url: string; label: string }> = {
  terms: {
    url: 'https://studywithus.app/terms',
    label: 'Abrir Termos no navegador',
  },
  privacy: {
    url: 'https://studywithus.app/privacy',
    label: 'Abrir Privacidade no navegador',
  },
  cookies: {
    url: 'https://studywithus.app/privacy#storage',
    label: 'Ver detalhes no navegador',
  },
  lgpd: {
    url: 'https://studywithus.app/account-deletion',
    label: 'Ver direitos e exclusão de dados',
  },
};

const POLICY_CONTENT: Record<
  LegalPolicyTab,
  { title: string; updatedAt: string; paragraphs: string[] }
> = {
  terms: {
    title: 'Termos de Uso',
    updatedAt: 'Última atualização: 2026',
    paragraphs: [
      'Bem-vindo ao StudyWithUs. Ao criar uma conta ou utilizar nosso aplicativo, você concorda em cumprir estes Termos de Uso e todas as leis e regulamentos aplicáveis.',
      'Você é responsável por manter a confidencialidade de suas credenciais de acesso e por todas as atividades realizadas em sua conta. É proibido publicar conteúdo ofensivo, fraudulento, discriminatório ou que viole direitos autorais de terceiros.',
      'A plataforma oferece ferramentas de acompanhamento de estudos, comunidades, rankings, ligas e desafios. Reservamo-nos o direito de suspender ou encerrar contas que violem as regras da comunidade ou tentem manipular pontuações e rankings.',
      'Assinaturas StudyWithUs Pro (In-App Purchase): os planos mensal e anual são cobrados diretamente na sua conta da App Store ou Google Play na confirmação da compra. A assinatura é renovada automaticamente, salvo cancelamento com pelo menos 24 horas de antecedência ao fim do período vigente. O gerenciamento, cancelamento e pedidos de reembolso seguem as políticas da respectiva loja.',
      'Você pode desativar temporariamente ou excluir permanentemente sua conta a qualquer momento na tela de Ajustes. Excluir a conta não cancela automaticamente assinaturas ativas na App Store ou Google Play.',
    ],
  },
  privacy: {
    title: 'Política de Privacidade',
    updatedAt: 'Última atualização: 2026',
    paragraphs: [
      'Levamos a privacidade dos seus dados a sério. Coletamos apenas as informações necessárias para operar sua conta, personalizar sua experiência acadêmica e calcular sua participação em comunidades e rankings.',
      'Se você optar por uma Conta Pública, seu perfil completo, conquistas, pontuações e atividades nas comunidades ficam visíveis para outros usuários. Em uma Conta Privada, apenas sua foto de perfil, @usuário, nome, biografia e estatísticas básicas ficam visíveis publicamente, enquanto seus check-ins e emblemas são restritos aos seus seguidores aprovados.',
      'Não vendemos seus dados pessoais a terceiros. As informações são armazenadas em ambiente seguro com criptografia em trânsito, armazenamento protegido de credenciais e controle de acesso rigoroso.',
      'Ao excluir sua conta, seus dados pessoais, postagens, comentários e histórico de pontuação são removidos permanentemente da plataforma.',
    ],
  },
  cookies: {
    title: 'Política de Cookies e Armazenamento Local',
    updatedAt: 'Última atualização: 2026',
    paragraphs: [
      'No aplicativo móvel e na versão web, utilizamos cookies e armazenamento local seguro (SecureStore e SQLite local) estritamente necessários para manter sua sessão autenticada, lembrar suas preferências de tema (Claro, Escuro ou Sistema), suportar fila offline de check-ins e garantir a segurança das requisições.',
      'Não utilizamos cookies de rastreamento publicitário de terceiros nem compartilhamos identificadores de uso com redes de anúncios.',
      'Você pode encerrar sua sessão ou limpar os dados do aplicativo nas configurações do seu dispositivo a qualquer momento.',
    ],
  },
  lgpd: {
    title: 'Diretrizes da Comunidade e LGPD',
    updatedAt: 'Conformidade: Lei 13.709/2018',
    paragraphs: [
      'Em conformidade com a Lei Geral de Proteção de Dados Pessoais (Lei 13.709/2018 — LGPD), garantimos a você os direitos de confirmação do tratamento, acesso, correção de dados incompletos ou desatualizados, anonimização, portabilidade e eliminação dos seus dados pessoais.',
      'As bases legais aplicáveis incluem a execução de contrato (prestação dos serviços da plataforma), o legítimo interesse (segurança e prevenção a fraudes) e o consentimento (como o envio de notificações push e preferências opcionais).',
      'Nossas comunidades promovem um ambiente colaborativo e respeitoso de estudos. Mantenha o respeito mútuo nos comentários, check-ins e desafios, evitando spam, plágio ou assédio.',
      'Para exercer qualquer direito previsto na Lei 13.709/2018 ou reportar abusos, utilize os canais de suporte ou as ferramentas de privacidade, desativação e exclusão disponíveis em Ajustes.',
    ],
  },
};

export function LegalPoliciesModal({
  visible,
  onClose,
  initialTab = 'terms',
}: LegalPoliciesModalProps) {
  const { colors, radii, spacing } = useTheme();
  const [activeTab, setActiveTab] = useState<LegalPolicyTab>(initialTab);

  useEffect(() => {
    if (visible) {
      setActiveTab(initialTab);
    }
  }, [visible, initialTab]);

  const currentPolicy = POLICY_CONTENT[activeTab];
  const externalLink = POLICY_EXTERNAL_URLS[activeTab];

  const handleOpenExternalUrl = () => {
    void Linking.openURL(externalLink.url).catch(() => undefined);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        edges={['top', 'bottom', 'left', 'right']}
        style={[styles.safeArea, { backgroundColor: colors.bgMain }]}
      >
        <View
          style={[
            styles.header,
            {
              borderBottomColor: colors.border,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
            },
          ]}
        >
          <View style={styles.headerTitleRow}>
            <FileText size={20} color={colors.primary} />
            <Text variant="h3">Políticas e Termos</Text>
          </View>
          <Pressable
            testID="legal-modal-close-button"
            accessibilityRole="button"
            accessibilityLabel="Fechar políticas legais"
            onPress={onClose}
            style={styles.closeButton}
          >
            <X size={22} color={colors.textMain} />
          </Pressable>
        </View>

        <View
          style={[
            styles.tabsContainer,
            {
              borderBottomColor: colors.border,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
              gap: spacing.xs,
            },
          ]}
        >
          {POLICY_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                testID={`legal-tab-${tab.id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveTab(tab.id)}
                style={[
                  styles.tabItem,
                  {
                    backgroundColor: active ? colors.primaryLight : colors.bgSecondary,
                    borderColor: active ? colors.primary : colors.border,
                    borderRadius: radii.pill,
                    paddingVertical: spacing.xs + 2,
                    paddingHorizontal: spacing.sm,
                  },
                ]}
              >
                <Text
                  variant="label"
                  color={active ? colors.primary : colors.textMuted}
                  style={{ fontSize: 13 }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing['3xl'],
          }}
        >
          <Card variant="elevated" style={{ gap: spacing.md }}>
            <View style={{ gap: 4 }}>
              <Text variant="h2" testID="legal-policy-title">
                {currentPolicy.title}
              </Text>
              <Text variant="caption">{currentPolicy.updatedAt}</Text>
            </View>

            {currentPolicy.paragraphs.map((paragraph, index) => (
              <Text key={`${activeTab}-${index}`} variant="body" color={colors.textMain}>
                {paragraph}
              </Text>
            ))}

            <Button
              testID="legal-open-external-url"
              title={externalLink.label}
              variant="secondary"
              fullWidth
              leftIcon={<ExternalLink size={15} color={colors.textMain} />}
              onPress={handleOpenExternalUrl}
            />
          </Card>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeButton: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
