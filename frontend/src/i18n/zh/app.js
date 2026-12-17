// Traductions chinoises, clé = texte français exact passé à t().
export default {
  'Merci, c’est envoyé': '谢谢，已发送',
  // App.jsx : récapitulatif des modifications
  'Nouvelle personne': '新增人物',
  'Personne': '人物',
  'Sticker': '贴纸',
  'Dessin': '绘图',
  'Texte': '文字',
  'Photo': '照片',
  'Annotation': '注释',
  'Relation': '关系',
  'Compte': '账号',

  // App.jsx : ajout de personnes et contributions
  "Ajoutez d'abord un parent à {name} pour pouvoir lui rattacher un frère ou une sœur.": '请先给{name}添加父母，然后才能为其添加兄弟或姐妹。',
  "Ajoutez d'abord un parent à cette personne pour pouvoir lui rattacher un frère ou une sœur.": '请先给这个人物添加父母，然后才能为其添加兄弟或姐妹。',
  "Erreur lors de l'ajout de la personne": '添加人物时出错',
  'Contribution de {name} · {date}': '{name}的贡献 · {date}',
  'Contribution de la famille · {date}': '家人的贡献 · {date}',
  "Erreur lors de l'envoi des contributions": '发送贡献时出错',

  // App.jsx : mot de passe de partage
  'Session invalide.': '会话无效。',
  "C'est bien lui. Rien ne change pour la famille.": '密码正确。家人那边没有任何变化。',
  "Ce n'est pas le mot de passe actuel de l'arbre.": '这不是家谱树当前的密码。',
  'Arbre introuvable.': '未找到家谱树。',
  'Minimum 8 caractères.': '至少8个字符。',
  "C'est déjà le mot de passe actuel.": '这已经是当前密码了。',
  'Mot de passe changé. Envoyez le nouveau à la famille.': '密码已更改。请把新密码发给家人。',

  // App.jsx : liens familiaux
  'Lien déjà présent': '该关系已存在',
  'Lien familial ajouté (démo locale)': '已添加亲属关系（本机演示）',
  // Invitations à créer son arbre (SIGNUP_PROMPTS)
  'Lien ajouté à la démo.': '已在演示中添加关系。',
  'Lien modifié dans la démo.': '已在演示中修改关系。',
  'Lien retiré de la démo.': '已从演示中移除关系。',
  'Votre essai reste dans la démo.': '你的尝试仍保留在演示中。',
  'Pour votre famille,': '给你的家人，',
  'créez votre arbre': '创建你的家谱树',
  'Votre famille': '你的家族',
  'Faire le mien': '创建我自己的',
  'un arbre pour votre famille, gratuit': '一棵给你家人的免费家谱树',
  // Plusieurs prénoms dans le champ Prénom
  'et': '和',
  'Lien familial ajouté': '已添加亲属关系',
  'Lien modifié (démo locale)': '已修改关系（本机演示）',
  'Lien modifié': '关系已修改',
  'Relation introuvable pour suppression': '找不到要删除的关系',
  'Lien familial supprimé (démo locale)': '已删除亲属关系（本机演示）',
  'Lien familial supprimé': '已删除亲属关系',

  // App.jsx : accès à l'arbre
  "Cet arbre n'existe pas.": '这棵家谱树不存在。',
  'Impossible de résoudre ce lien de partage.': '无法打开此分享链接。',
  "Aucun arbre accessible n'a pu être chargé automatiquement.": '没有任何可自动加载的家谱树。',
  'Session invalide ou expirée. Reconnectez-vous.': '会话无效或已过期。请重新登录。',

  // App.jsx : arbre vide
  'Fermer': '关闭',
  'Ajouter une première personne': '添加第一位人物',
  'Commencez par vous': '从你自己开始',
  'Ajouter une personne': '添加人物',

  // ErrorBoundary, BootLoader
  'Une erreur inattendue est survenue': '发生了意外错误',
  "L'application a rencontré un problème. Vous pouvez essayer de recharger ou revenir à l'écran précédent.": '应用程序遇到了问题。你可以尝试刷新页面或返回上一屏。',
  'Réessayer': '重试',
  'Recharger la page': '重新加载页面',
  'Arbre prêt': '家谱树已就绪',

  // utils/mediaUpload.js
  'Saisissez le texte de la citation.': '请输入引文内容。',
  'Sélectionnez un fichier.': '请选择一个文件。',
  'Fichier invalide.': '无效文件。',
  'Fichier trop volumineux (max 20 Mo).': '文件过大（最多20 MB）。',
  'Image trop volumineuse (max 5 Mo).': '图片过大（最多5 MB）。',
  'Média {n}': '媒体{n}',

  // utils/errorMessages.js
  'Mot de passe invalide ou accès expiré.': '密码无效或访问权利已过期。',
  'Trop de tentatives. Réessayez dans une minute.': '尝试次数过多。请等一分钟再重试。',
  "Trop de tentatives. Réessayez dans {count} minutes.": "尝试次数过多。请在{count}分钟后重试。",
  "Trop de tentatives. Réessayez dans une heure.": "尝试次数过多。请一小时后重试。",
  "Adresse de l'arbre invalide : 3 à 64 caractères, lettres minuscules, chiffres et tirets.": "树地址无效：长度须为 3 到 64 个字符，且只能包含小写字母、数字和短横线。",
  "Cette adresse d'arbre est déjà prise. Choisissez-en une autre.": "这个树地址已被占用。请换一个。",
  "C'est déjà enregistré.": "已经保存。",
  'Mot de passe incorrect.': '密码错误。',
  'Session expirée. Reconnectez-vous puis réessayez.': '会话已过期。请重新登录后重试。',
  'Saisissez votre mot de passe actuel.': '请输入你当前的密码。',
  'Impossible de supprimer le compte pour le moment. Réessayez plus tard.': '现在无法删除账号。请稍后再试。',
  'Image trop volumineuse (maximum 5 Mo).': '图片过大（最多5 MB）。',
  "Format d'avatar invalide. Utilisez une image.": '头像格式无效。请使用图片。',
  'Le fichier média envoyé est invalide.': '发送的媒体文件无效。',
  'Le format de fichier ne correspond pas au type de média choisi.': '文件格式与所选媒体类型不匹配。',
  'Ajoutez le texte de la citation.': '请添加引文文字。',
  "L'arbre n'a plus de place pour de nouveaux souvenirs. Son propriétaire peut en supprimer.": '这棵家谱树已经没有空间放新回忆了。它的所有者可以删除一些。',
  "Parenthèse manque de place pour le moment. Réessayez plus tard.": "Parenthèse 目前空间不足，请稍后再试。",
  "Un arbre pas encore gardé a peu de place pour les souvenirs. Gardez votre arbre pour en ajouter d’autres.": "尚未保留的家谱树存放回忆的空间有限。保留你的家谱树即可添加更多。",
  "Nom d'arbre invalide : entre 2 et 120 caractères.": '家谱树名无效：必须为2到120个字符。',
  'Mots de passe invalides : entre 8 et 128 caractères.': '密码无效：必须为8到128个字符。',
  'Erreur formulaire : {error}': '表单错误：{error}',
  'Données invalides. Vérifiez les champs.': '数据无效。请检查字段。',
  'Session invalide ou identifiants incorrects.': '会话无效或账号密码不正确。',
  'Accès refusé pour cet arbre.': '拒绝访问这棵家谱树。',
  'Ressource introuvable.': '未找到资源。',
  'Le serveur ne répond pas. Vérifiez la connexion et réessayez.': '服务器没有响应。请检查网络后重试。',
  // App.jsx : enregistrement automatique en quittant une fiche
  'Modifications de {name} enregistrées': '已保存{name}的修改',
  "Ce fichier est trop gros pour être importé d’un coup : au-delà de 20 000 personnes ou de 10 Mo. Exportez une partie de l’arbre depuis votre logiciel, une branche par exemple, puis importez-la.": "这个文件太大，无法一次性导入：人物超过2万个或文件超过10 MB。请从你的软件中导出树的一部分，例如一个分支，然后再导入。",
  "Un autre import est en cours sur Parenthèse. Réessayez dans une minute.": "Parenthèse正在进行另一次导入。请一分钟后重试。",
}

