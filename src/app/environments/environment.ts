export const environment = {
  production: false,

  // 🎨 Personalización de la Marca
  marca: {
    icono: '', // Para Vaca Congelada lo cambias a '🐄'
    textoNormal: 'BOKA2', // Ej: 'Vaca'
    textoHighlight: 'POS' // Ej: 'Congelada'
  },

  // 🔥 Llaves de Firebase 
  firebase: {

      apiKey: "AIzaSyBn59rYG2UK9k-OrJLBayFSkfo5ZYnn5kw",
  authDomain: "boka2-5eba0.firebaseapp.com",
  projectId: "boka2-5eba0",
  storageBucket: "boka2-5eba0.firebasestorage.app",
  messagingSenderId: "620946859154",
  appId: "1:620946859154:web:9fbef675a1bbb58d85724b",
  measurementId: "G-3P9PJ2LKPV"
    /*

    apiKey: "AIzaSyDN46MlSMvkS3kNiHuzkaI_KveF6C_qteA",
    authDomain: "calidadtestpos.firebaseapp.com",
    projectId: "calidadtestpos",
    storageBucket: "calidadtestpos.firebasestorage.app",
    messagingSenderId: "125916008687",
    appId: "1:125916008687:web:fbae0f82e1fa43faa84b1a",
    measurementId: "G-SXFEPFP48B"*/
  },
  deliFlashFirebase: {
    apiKey: "AIzaSyAD8tqiBuRWiswui20OWfIvZ8TxDE-MhPg",
    authDomain: "landing-8065c.firebaseapp.com",
    projectId: "landing-8065c",
    storageBucket: "landing-8065c.firebasestorage.app",
    messagingSenderId: "1054126716044",
    appId: "1:1054126716044:web:ec2cce0518bb9776a337a9",
    measurementId: "G-C8BJCDSQCY"
  }
};
  /*     apiKey: "AIzaSyDwette1hxHFka0FxxALAhwvaW_bLlromg",
      authDomain: "vacacongelada-827b6.firebaseapp.com",
      projectId: "vacacongelada-827b6",
      storageBucket: "vacacongelada-827b6.firebasestorage.app",
      messagingSenderId: "463735002973",
      appId: "1:463735002973:web:a23f5c3f8c8bece3d2fab4",
      measurementId: "G-RQGZ59QJNV"
  */

      /*
      {
  "type": "service_account",
  "project_id": "vacacongelada-827b6",
  "private_key_id": "0d76cbe69f53627dfd389764d02ff9f8976bcf14",
  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQCezUQ4I0BgvzU5\nIq6JN1/XbCoAyDdj1vXSpCiGKEIft8LAhKqppV33cJF5CcZh4mrPY35qHjZKnqF7\nIL214PZoTDfIRlc5rbT2NzceDikF5ehxQ0PXYe9/m3Iy1szafxIw7ngWNGBYUAUg\nlCTZGlXsUQkxXE8N9WmSIKVNqCA+N+Uf2HCZvMG+OY2jt2uSfQpEeW6fUMyPIZnR\nBvsq5KUzf0fdOqcPjuPsMgU/i7Rjr64mefCjF7pUGHc3OjPlz+MnrJQqhw16I4Ou\ng25d4U5qBiDp7yWIph8palICGd1VyR9XEJPzlWUSwwg1hMTRl+iWwz9ttAA02CTU\nM1S0tFtdAgMBAAECggEAHnef8cxTnuw4fCaLCYECBpz2PxGqzOEyZzA/JSQmsZqq\nRxD9BFDZoy5p/qixMtkDqJf8akQzIuRl829f7nwDkpWi8y4JsKOC72U/Eilh1gOa\n8dYXt0RPNLKgeaAMDBSqqxApoor4fCEYJry9iBi9KPqQMrP05+bwkwxn4qsRypXV\n2gQd0vzcOMLh2tQnUnAAl1kzVz4Bwn47TyMRZtmLMvwVM8PQFpGF+rToJ/fv/f+H\nAc8fIhJshsHcoJkaaDUpxUwSkUxvn5aEgBGfxumT13zpQpmJ1+dcByw2NoI7MV1o\nct58+9X5V174xA4E4edwluBKoGudoosj9dTUcB8taQKBgQDQuYjWE4sFQmLtxn4U\npf60vNQ/W7lMZR6G9bKb/B/YqdGuszYj0eXZzB161C+HGa069PizXoAa2EmyKQ7b\ng1o9gMdCi0zRPgzXh5UA/WopkBgFmbkszliJ3R/3xAtNRMWt76i5dCd9OtfBLqMP\n82Q62yiwD1QGlBPq7jepi1x1mQKBgQDCxQ5o0YrcyYzG3o/+QoCVUgWGEcy7Q4Sc\nwHUAuDl3FOx7JtS8ccD98gdMpRvkMs3THf9ZfjMLDnJniHdmQ4LYhuiURH+rTW1e\nPPfobRODR3DTyz/p2InW8qF+v46Yyejco4uBs6Xuspu5OZJr3TaDjlYDa7Sn4ost\nfqP/ordmZQKBgEpMkUIrSMSBgjfD/aOaB1YNFbzMCOUB5eEC2yadlDSLFuIKV05e\n7GQgPao4mAaOhFTFWTZ4gD+OGIW8CdboJhpYmhW9AoZFgUrDr63fh4fuDC8KLpmd\nhnTk6vlGpwNFZNzqv/PsPhZc+OqCkHcgG+C7nPs3KaEB2yk4zUWkHzCZAoGBAJ/I\n0+JwDZDGFKTNz6mS2zQk/v0XOzNh17hVN2eouxQTaVI68AnM9Lwgw5ZAWdpjR3Hs\nSSEdJDjs2DRRw0p1FjIWs1V3wJlDQvct41+dpIVtpYVLWBq7F5HsqUp3Uj/MXSot\nTXTRcc6aXqCdN58f8uoIak4SHToh43YmT9qXngf1AoGBAIyDAeM4ejG1hdFNjfrH\n2ZJ3pq56j01PEamIfZ7E+Zfd6jZdH7Qbn0V1y7GEKkSPEPFZfblUq0dK144xUch0\n6NxLKj/wcOPWHbJAqkvgf8E6szNmYAdUanD6Txk5+5z1T5TRSTW1ZH2/RRmgu/38\na3dkAIa2I8BsaiLg5p83Af9U\n-----END PRIVATE KEY-----\n",
  "client_email": "firebase-adminsdk-fbsvc@vacacongelada-827b6.iam.gserviceaccount.com",
  "client_id": "107100217887661048938",
  "auth_uri": "https://accounts.google.com/o/oauth2/auth",
  "token_uri": "https://oauth2.googleapis.com/token",
  "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
  "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-fbsvc%40vacacongelada-827b6.iam.gserviceaccount.com",
  "universe_domain": "googleapis.com"
}

            <button [class.active]="activeTab === 'inventario'" (click)="setTab('inventario')">📦 Inventario</button>

*/

