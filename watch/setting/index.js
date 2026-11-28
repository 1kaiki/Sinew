// Tela de configurações do Forja dentro do app Zepp (no celular).
// O usuário digita o código gerado no app Forja (Perfil → Parear relógio).

AppSettingsPage({
  build(props) {
    const status = props.settingsStorage.getItem('pairStatus') || 'Não pareado'
    const pareado = !!props.settingsStorage.getItem('deviceToken')

    return Section({ style: { padding: '24px 16px' } }, [
      Text({ bold: true, paragraph: true, style: { fontSize: '22px' } }, ['Forja']),
      Text({ paragraph: true, style: { color: '#666', marginBottom: '16px' } }, [
        'No app Forja, vá em Perfil → Parear relógio, gere um código e digite aqui.',
      ]),
      TextInput({
        label: 'Código de 6 dígitos',
        placeholder: '000000',
        settingsKey: 'pairCode',
        maxLength: 6,
      }),
      Text({ paragraph: true, style: { marginTop: '16px', color: pareado ? '#13A35B' : '#666' } }, [status]),
      pareado
        ? Button({
            label: 'Desparear',
            style: { marginTop: '24px' },
            onClick: () => {
              props.settingsStorage.removeItem('deviceToken')
              props.settingsStorage.setItem('pairStatus', 'Não pareado')
            },
          })
        : null,
    ].filter(Boolean))
  },
})
